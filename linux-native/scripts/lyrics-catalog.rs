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
            if let Some(Value::Array(records)) = response.json() {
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
