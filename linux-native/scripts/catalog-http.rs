use serde_json::Value;
use std::{io::{BufRead, BufReader, Read, Write}, process::{Command, Stdio}};

pub(crate) struct Response {
    pub(crate) status: u16,
    pub(crate) location: Option<String>,
    pub(crate) body: Vec<u8>,
}

impl Response {
    pub(crate) fn json(&self) -> Option<Value> {
        (self.status == 200).then(|| serde_json::from_slice(&self.body).ok()).flatten()
    }
}

pub(crate) fn get(hosts: &[&str], url: &str, accept: &str, token: Option<&str>, limit: usize) -> Option<Response> {
    if url.chars().any(|ch| ch.is_control() || matches!(ch, '"' | '\\')) {
        return None;
    }
    let host = url.strip_prefix("https://")?.split('/').next()?;
    if !hosts.contains(&host) {
        return None;
    }
    let mut config = format!("url = \"{url}\"\nheader = \"Accept: {accept}\"\n");
    config.push_str("user-agent = \"Mozilla/5.0 AppleWebKit/537.36 Chrome/120 Safari/537.36\"\n");
    if let Some(token) = token {
        if host != "api.soundcloud.com" || token.chars().any(|ch| ch.is_control() || matches!(ch, '"' | '\\')) {
            return None;
        }
        config.push_str(&format!("header = \"Authorization: OAuth {token}\"\n"));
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
        "--proto", "=https", "--connect-timeout", "3", "--max-time", "5",
    ]).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().ok()?;

    let response = (|| {
        child.stdin.take()?.write_all(config.as_bytes()).ok()?;
        let mut reader = BufReader::new(child.stdout.take()?);
        let mut headers = (&mut reader).take(32 * 1024);
        let mut line = String::new();
        headers.read_line(&mut line).ok()?;
        let status = line.split_ascii_whitespace().nth(1)?.parse().ok()?;
        let mut location = None;
        loop {
            line.clear();
            if headers.read_line(&mut line).ok()? == 0 { return None; }
            if line.trim().is_empty() { break; }
            if let Some((key, value)) = line.split_once(':') {
                if key.eq_ignore_ascii_case("location") { location = Some(value.trim().to_owned()); }
            }
        }
        let mut body = Vec::new();
        reader.take(limit as u64).read_to_end(&mut body).ok()?;
        Some(Response { status, location, body })
    })();
    if child.try_wait().ok().flatten().is_none() { let _ = child.kill(); }
    let _ = child.wait();
    response
}
