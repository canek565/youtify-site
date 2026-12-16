use serde_json::{Value, json};
use std::io::{self, Read};
use super::catalog_http;

fn search(input: &Value) -> Value {
    let field = |name: &str| input[name].as_str().filter(|value| !value.trim().is_empty() && value.len() <= 1024);
    let query = if let (Some(title), Some(artist)) = (field("track_name"), field("artist_name")) {
        format!("track_name={}&artist_name={}", catalog_http::query_value(title), catalog_http::query_value(artist))
    } else if let Some(query) = field("q") {
        format!("q={}", catalog_http::query_value(query))
    } else {
        return json!({ "status": "missing", "records": [] });
    };
    let url = format!("https://lrclib.net/api/search?{query}");
    let Some(response) = catalog_http::get(&["lrclib.net"], &url, "application/json", None, 4 * 1024 * 1024) else {
        return json!({ "status": "unavailable" });
    };
    match response.status {
        404 => json!({ "status": "missing", "records": [] }),
        429 => json!({ "status": "limited", "retryAfter": response.retry_after.unwrap_or(60).clamp(1, 3600) }),
        200 => {
            if let Some(Value::Array(mut records)) = response.json() {
                for record in &mut records {
                    if let Some(Value::String(lrc)) = record.get_mut("syncedLyrics") {
                        if lrc.contains('<') { *lrc = normalize_enhanced(lrc); }
                    }
                }
                json!({ "status": "ok", "records": records })
            } else {
                json!({ "status": "unavailable" })
            }
        }
        _ => json!({ "status": "unavailable" }),
    }
}

pub fn run() {
    let result = (|| -> io::Result<()> {
        let mut bytes = Vec::new();
        io::stdin().lock().take(8192).read_to_end(&mut bytes)?;
        let input: Value = serde_json::from_slice(&bytes).map_err(io::Error::other)?;
        serde_json::to_writer(io::stdout(), &search(&input)).map_err(io::Error::other)
    })();
    if let Err(error) = result {
        eprintln!("{error}");
        std::process::exit(1);
    }
}
// Enhanced LRC uses angle brackets for individual word onsets.
// Keep ordinary LRC, global offsets and unrelated markup intact.
fn millis(tag: &str) -> Option<u32> {
    let (minutes, seconds) = tag.split_once(':')?;
    if minutes.is_empty() || minutes.len() > 3 || !minutes.bytes().all(|c| c.is_ascii_digit()) { return None; }
    let (seconds, decimals) = seconds.split_once('.').unwrap_or((seconds, ""));
    if seconds.len() != 2 || !seconds.bytes().all(|c| c.is_ascii_digit()) ||
       decimals.len() > 3 || !decimals.bytes().all(|c| c.is_ascii_digit()) { return None; }
    let seconds = seconds.parse::<u32>().ok()?;
    if seconds >= 60 { return None; }
    let fraction = decimals.parse::<u32>().unwrap_or(0) * 10u32.pow(3 - decimals.len() as u32);
    Some(minutes.parse::<u32>().ok()? * 60000 + seconds * 1000 + fraction)
}

fn normalize_enhanced(lrc: &str) -> String {
    let mut output = String::with_capacity(lrc.len());
    for line in lrc.split_inclusive('\n') {
        let mut tail = line;
        let mut times = Vec::new();
        while let Some((tag, rest)) = tail.strip_prefix('[').and_then(|v| v.split_once(']')) {
            let Some(t) = millis(tag) else { break };
            times.push(t);
            tail = rest;
        }
        if times.is_empty() || !tail.contains('<') {
            output.push_str(line);
            continue;
        }
        let prefix = line.len() - tail.len();
        let mut words = String::new();
        let mut first = None;
        while let Some((before, after)) = tail.split_once('<') {
            words.push_str(before);
            if let Some(tag) = after.as_bytes().iter().take(11).position(|&b| b == b'>').map(|i| &after[..i]) {
                if let Some(t) = millis(tag) {
                    if words.trim().is_empty() { first = Some(t); }
                    tail = &after[tag.len()+1..];
                    continue;
                }
            }
            words.push('<');
            tail = after;
        }
        words.push_str(tail);
        let delay = first.unwrap_or(0).saturating_sub(times[0]);
        if delay == 0 || delay > 10000 || words.trim().is_empty() {
            output.push_str(&line[..prefix]);
        } else {
            for t in times {
                let t = t + delay;
                output.push_str(&format!("[{:02}:{:02}.{:03}]", t / 60000, t / 1000 % 60, t % 1000));
            }
        }
        output.push_str(&words);
    }
    output
}

#[cfg(test)]
mod enhanced_tests {
    use super::*;
    #[test]
    fn aligns_repeated_lines() {
        assert_eq!(normalize_enhanced("[offset:-150]\n[00:01.00][00:10.00]<00:01.350>One <00:02.1>two\n"),
                   "[offset:-150]\n[00:01.350][00:10.350]One two\n");
    }
    #[test]
    fn keeps_plain_text() {
        let original = "[00:04.12]A < B <tag>\n[00:09.00]\n";
        assert_eq!(normalize_enhanced(original), original);
        assert_eq!(normalize_enhanced("[00:01]Текст <00:03.00>песни"), "[00:01]Текст песни");
    }
}
