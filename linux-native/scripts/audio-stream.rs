use std::io::{self, BufRead, BufReader, Read, Write};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};

const MAX_HEADERS: usize = 32 * 1024;
const AUDIO_HEADERS: &[&str] = &["content-type", "content-length", "content-range", "content-encoding"];

fn invalid() -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, "Invalid audio response or request")
}

fn bounded_line(input: &mut impl BufRead, remain: &mut usize) -> io::Result<String> {
    let mut line = String::new();
    let read = input.take(*remain as u64).read_line(&mut line)?;
    if read == 0 || !line.ends_with('\n') { return Err(invalid()); }
    *remain -= read;
    Ok(line.trim_end_matches(['\r', '\n']).to_string())
}

fn config_string(value: &str) -> io::Result<String> {
    if value.chars().any(char::is_control) { return Err(invalid()); }
    Ok(value.replace('\\', "\\\\").replace('"', "\\\""))
}

fn content_range(value: &str) -> Option<(u64, u64, Option<u64>)> {
    let (span, total) = value.strip_prefix("bytes ")?.split_once('/')?;
    let (first, last) = span.split_once('-')?;
    let (first, last) = (first.parse().ok()?, last.parse().ok()?);
    let total = if total == "*" { None } else { Some(total.parse().ok()?) };
    if last < first || total.is_some_and(|size| last >= size) { return None; }
    Some((first, last, total))
}

fn requested_start(range: &str) -> Option<u64> {
    range.strip_prefix("bytes=")?.split_once('-')?.0.parse().ok()
}

fn supported_type(mime: &str) -> bool {
    let mime = mime.split(';').next().unwrap_or("").trim().to_ascii_lowercase();
    mime.starts_with("audio/") || matches!(mime.as_str(), "video/mp4" | "video/webm" | "application/octet-stream")
}

fn read_response(input: &mut impl BufRead, range: &str) -> io::Result<(u16, Vec<(String, String)>)> {
    let mut remain = MAX_HEADERS;
    loop {
        let line = bounded_line(input, &mut remain)?;
        let mut parts = line.split_whitespace();
        if !parts.next().is_some_and(|version| version.starts_with("HTTP/")) { return Err(invalid()); }
        let status: u16 = parts.next().and_then(|part| part.parse().ok()).ok_or_else(invalid)?;
        let mut headers = Vec::new();
        loop {
            let line = bounded_line(input, &mut remain)?;
            if line.is_empty() { break; }
            let (name, value) = line.split_once(':').ok_or_else(invalid)?;
            let name = name.to_ascii_lowercase();
            if !AUDIO_HEADERS.contains(&name.as_str()) { continue; }
            if headers.iter().any(|(existing, _)| *existing == name) { return Err(invalid()); }
            let value = value.trim();
            if value.chars().any(char::is_control) { return Err(invalid()); }
            headers.push((name, value.to_string()));
        }
        if (100..200).contains(&status) { continue; }
        let header = |name: &str| headers.iter().find(|(key, _)| key == name).map(|(_, value)| value.as_str());
        if !matches!(status, 200 | 206) || !header("content-type").is_some_and(supported_type)
            || header("content-encoding").is_some_and(|value| !value.eq_ignore_ascii_case("identity"))
            || header("content-length").is_some_and(|value| value.parse::<u64>().is_err() || value == "0") {
            return Err(invalid());
        }
        if status == 206 {
            let (first, last, _) = header("content-range").and_then(content_range).ok_or_else(invalid)?;
            if requested_start(range).is_some_and(|requested| requested != first) ||
                header("content-length").and_then(|value| value.parse::<u64>().ok())
                    .is_some_and(|length| Some(length) != last.checked_sub(first).and_then(|span| span.checked_add(1))) {
                return Err(invalid());
            }
        }
        return Ok((status, headers));
    }
}

fn start_curl(config: &str) -> io::Result<Child> {
    let program = if cfg!(windows) {
        std::path::PathBuf::from(std::env::var_os("SystemRoot").ok_or_else(invalid)?).join("System32/curl.exe")
    } else {
        std::path::PathBuf::from("curl")
    };
    let mut command = Command::new(program);
    command.args(["--disable", "--config", "-", "--globoff", "--no-buffer", "--silent", "--include", "--suppress-connect-headers",
        "--proto", "=https", "--connect-timeout", "3", "--speed-limit", "1", "--speed-time", "12"])
        .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    let mut child = command.spawn()?;
    let result = child.stdin.take().ok_or_else(invalid).and_then(|mut input| input.write_all(config.as_bytes()));
    if let Err(error) = result {
        let _ = child.kill();
        let _ = child.wait();
        return Err(error);
    }
    Ok(child)
}

fn stream_audio() -> io::Result<()> {
    let mut input = io::stdin().lock();
    let mut remain = MAX_HEADERS;
    let url = bounded_line(&mut input, &mut remain)?;
    if !url.starts_with("https://") { return Err(invalid()); }
    let mut config = format!("url = \"{}\"\nheader = \"Accept-Encoding: identity\"\n", config_string(&url)?);
    let mut range = String::new();
    loop {
        let line = bounded_line(&mut input, &mut remain)?;
        if line.is_empty() { break; }
        let (name, value) = line.split_once(':').ok_or_else(invalid)?;
        let name = name.to_ascii_lowercase();
        if !matches!(name.as_str(), "user-agent" | "referer" | "origin" | "accept" | "range") { continue; }
        if name == "range" { range = value.trim().to_string(); }
        config.push_str(&format!("header = \"{}\"\n", config_string(&line)?));
    }
    drop(input);
    let mut child = start_curl(&config)?;
    let mut curl = BufReader::new(child.stdout.take().ok_or_else(invalid)?);
    let child = Arc::new(Mutex::new(child));
    let watched = Arc::clone(&child);
    std::thread::spawn(move || {
        let _ = io::stdin().read(&mut [0u8]);
        let _ = watched.lock().unwrap().kill();
    });
    let result = (|| {
        let (status, headers) = read_response(&mut curl, &range)?;
        let mut first_byte = [0];
        curl.read_exact(&mut first_byte)?;
        let mut output = io::stdout().lock();
        write!(output, "{status}\n")?;
        for (name, value) in headers {
            writeln!(output, "{name}: {value}")?;
        }
        output.write_all(b"\n")?;
        output.write_all(&first_byte)?;
        output.flush()?;
        io::copy(&mut curl, &mut output)?;
        output.flush()
    })();
    let mut child = child.lock().unwrap();
    if result.is_err() { let _ = child.kill(); }
    let status = child.wait()?;
    result?;
    if status.success() { Ok(()) } else { Err(invalid()) }
}

pub fn run() {
    if stream_audio().is_err() { std::process::exit(1); }
}

#[cfg(windows)]
fn main() {
    run();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_partial_audio_and_leaves_the_body_unread() {
        let mut wire = b"HTTP/2 206\r\nContent-Type: audio/mp4; codecs=\"mp4a.40.2\"\r\nContent-Length: 4\r\nContent-Range: bytes 4-7/16\r\n\r\nabcd".as_slice();
        let (status, headers) = read_response(&mut wire, "bytes=4-7").unwrap();
        assert_eq!(status, 206);
        assert_eq!(headers[0].1, "audio/mp4; codecs=\"mp4a.40.2\"");
        assert_eq!(wire, b"abcd");
    }

    #[test]
    fn skips_informational_headers() {
        let mut wire = b"HTTP/1.1 103 Early Hints\r\nLink: </example>\r\n\r\nHTTP/1.1 200 OK\r\nContent-Type: audio/webm\r\n\r\na".as_slice();
        assert_eq!(read_response(&mut wire, "").unwrap().0, 200);
        assert_eq!(wire, b"a");
    }

    #[test]
    fn rejects_wrong_ranges_and_invalid_media() {
        let fix = |headers: &str| format!("HTTP/1.1 206 Partial Content\r\n{headers}\r\n");
        for headers in [
            "Content-Type: text/html\r\nContent-Range: bytes 4-7/16\r\n",
            "Content-Type: audio/mpeg\r\nContent-Range: bytes 0-3/16\r\n",
            "Content-Type: audio/mpeg\r\nContent-Range: bytes 4-7/6\r\n",
            "Content-Type: audio/mpeg\r\nContent-Length: 3\r\nContent-Range: bytes 4-7/16\r\n",
            "Content-Type: audio/mpeg\r\nContent-Encoding: gzip\r\nContent-Range: bytes 4-7/16\r\n",
        ] {
            assert!(read_response(&mut fix(headers).as_bytes(), "bytes=4-7").is_err());
        }
        assert!(config_string("header\ninjection").is_err());
    }
}
