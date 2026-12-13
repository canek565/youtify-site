use serde_json::Value;
use std::{io::{BufRead, BufReader, Read, Write}, process::{Command, Stdio}};

pub(crate) struct Response {
    pub(crate) status: u16,
    pub(crate) location: Option<String>,
    pub(crate) retry_after: Option<u64>,
    pub(crate) body: Vec<u8>,
}

impl Response {
    pub(crate) fn json(&self) -> Option<Value> {
        (self.status == 200).then(|| serde_json::from_slice(&self.body).ok()).flatten()
    }
}

pub(crate) fn get(hosts: &[&str], url: &str, accept: &str, token: Option<&str>, limit: usize) -> Option<Response> {
    if token.is_some() && !url.starts_with("https://api.soundcloud.com/") { return None; }
    let authorization = token.map(|value| format!("OAuth {value}"));
    request(hosts, url, accept, authorization.as_deref(), None, limit)
}

pub(crate) fn request(
    hosts: &[&str], url: &str, accept: &str, authorization: Option<&str>,
    form: Option<&str>, limit: usize,
) -> Option<Response> {
    fn unsafe_config(value: &str) -> bool {
        value.chars().any(|ch| ch.is_control() || matches!(ch, '"' | '\\'))
    }
    if unsafe_config(url) || authorization.is_some_and(unsafe_config) || form.is_some_and(unsafe_config) {
        return None;
    }
    let host = url.strip_prefix("https://")?.split('/').next()?;
    if !hosts.contains(&host) { return None; }
    let mut config = format!("url = \"{url}\"\nheader = \"Accept: {accept}\"\n");
    config.push_str("user-agent = \"Mozilla/5.0 AppleWebKit/537.36 Chrome/120 Safari/537.36\"\n");
    if host == "lrclib.net" {
        config.push_str("header = \"Lrclib-Client: Youtify/1.2.4 (https://youtify-site.vercel.app/)\"\n");
    }
    if let Some(authorization) = authorization {
        config.push_str(&format!("header = \"Authorization: {authorization}\"\n"));
    }
    if let Some(form) = form {
        config.push_str(&format!("header = \"Content-Type: application/x-www-form-urlencoded\"\ndata = \"{form}\"\n"));
    }
    #[cfg(windows)]
    let mut command = {
        use std::{os::windows::process::CommandExt, path::PathBuf};
        let mut command = Command::new(PathBuf::from(std::env::var_os("SystemRoot")?).join("System32/curl.exe"));
        command.creation_flags(0x08000000);
        command
    };
    #[cfg(not(windows))]
    let mut command = Command::new("curl");
    let mut child = command.args([
        "--disable", "--config", "-", "--globoff", "--silent", "--include", "--suppress-connect-headers",
        "--proto", "=https", "--connect-timeout", "3", "--max-time",
        if matches!(host, "accounts.spotify.com" | "api.spotify.com") { "7" } else if host == "lrclib.net" { "2.8" } else { "5" },
    ]).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().ok()?;

    let response = (|| {
        child.stdin.take()?.write_all(config.as_bytes()).ok()?;
        let mut reader = BufReader::new(child.stdout.take()?);
        let mut headers = (&mut reader).take(32 * 1024);
        let mut line = String::new();
        headers.read_line(&mut line).ok()?;
        let status = line.split_ascii_whitespace().nth(1)?.parse().ok()?;
        let mut location = None;
        let mut retry_after = None;
        loop {
            line.clear();
            if headers.read_line(&mut line).ok()? == 0 { return None; }
            if line.trim().is_empty() { break; }
            if let Some((key, value)) = line.split_once(':') {
                if key.eq_ignore_ascii_case("location") { location = Some(value.trim().to_owned()); }
                if key.eq_ignore_ascii_case("retry-after") { retry_after = value.trim().parse().ok(); }
            }
        }
        let mut body = Vec::new();
        reader.take(limit as u64).read_to_end(&mut body).ok()?;
        Some(Response { status, location, retry_after, body })
    })();
    if child.try_wait().ok().flatten().is_none() { let _ = child.kill(); }
    let _ = child.wait();
    response
}

pub(crate) fn query_value(value: &str) -> String {
    let mut encoded = String::new();
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            encoded.push(byte as char);
        } else {
            use std::fmt::Write;
            let _ = write!(encoded, "%{byte:02X}");
        }
    }
    encoded
}
