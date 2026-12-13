#[path = "../../rust/track-selection/soundcloud.rs"]
mod search;

use search::{SearchEndpoint, canonical_link, encode_query, query_url};
use serde_json::{Value, json};
use std::{
    collections::HashSet,
    io::{self, BufRead, BufReader, Read, Write},
    process::{Command, Stdio},
    time::{Duration, Instant},
};

const PUBLIC: &str = "https://soundcloud.com";
const API: &str = "https://api-v2.soundcloud.com";
const PAGE_LIMIT: usize = 384 * 1024;

struct Response {
    status: u16,
    location: Option<String>,
    body: Vec<u8>,
}

impl Response {
    fn json(&self) -> Option<Value> {
        (self.status == 200).then(|| serde_json::from_slice(&self.body).ok()).flatten()
    }
}

fn get(url: &str, accept: &str, token: Option<&str>, limit: usize) -> Option<Response> {
    if url.chars().any(|ch| ch.is_control() || matches!(ch, '"' | '\\')) {
        return None;
    }
    let host = url.strip_prefix("https://")?.split('/').next()?;
    if !matches!(host, "soundcloud.com" | "on.soundcloud.com" | "snd.sc" | "api-v2.soundcloud.com" | "api.soundcloud.com") {
        return None;
    }
    let mut config = format!("url = \"{url}\"\nheader = \"Accept: {accept}\"\n");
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

fn text<'a>(value: &'a Value, default: &'a str) -> &'a str {
    value.as_str().filter(|value| !value.is_empty()).unwrap_or(default)
}

fn number(value: &Value) -> f64 {
    value.as_f64().or_else(|| value.as_str()?.trim().parse().ok())
        .filter(|value| value.is_finite()).unwrap_or(0.0)
}

fn identifier(value: &Value) -> Option<u64> {
    value.as_u64().or_else(|| value.as_str()?.parse().ok())
}

fn artwork(value: &Value) -> &str {
    let Some(url) = value.as_str() else { return ""; };
    let Some(host) = url.strip_prefix("https://").and_then(|rest| rest.split('/').next()) else { return ""; };
    if (host == "sndcdn.com" || host.ends_with(".sndcdn.com"))
        && host.bytes().all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'.' | b'-'))
        && !url.chars().any(|ch| ch.is_control() || ch == '\\')
    {
        url
    } else {
        ""
    }
}

fn map_track(track: &Value, user: &Value, profile: bool) -> Option<Value> {
    let url = canonical_link(track["permalink_url"].as_str()?)?;
    let path = url.strip_prefix(PUBLIC)?;
    let title = track["title"].as_str()?;
    if track["access"] == "blocked" || (profile && track["policy"] == "BLOCK") { return None; }
    let artist = text(&track["user"]["username"], text(&user["username"], ""));
    if artist.is_empty() || (!profile && title.is_empty()) { return None; }
    let mut value = json!({
        "id": format!("sc:{path}"), "platform": "soundcloud", "title": title, "artist": artist,
        "externalUrl": url, "soundCloudUrl": url, "artwork": artwork(&track["artwork_url"]),
        "artistArtwork": artwork(&user["avatar_url"]), "durationMs": number(&track["duration"]),
        "verifiedUploader": track["user"]["verified"] == true
    });
    if profile { value["plays"] = json!(number(&track["playback_count"])); }
    Some(value)
}

fn resolve(query: &str) -> Option<Value> {
    let mut url = canonical_link(query)?;
    for _ in 0..3 {
        if url.starts_with(PUBLIC) { break; }
        let response = get(&url, "*/*", None, 4096)?;
        if !(300..400).contains(&response.status) { return None; }
        let location = response.location?;
        let absolute = if location.starts_with('/') && !location.starts_with("//") {
            format!("{}{}", url.split('/').take(3).collect::<Vec<_>>().join("/"), location)
        } else { location };
        url = canonical_link(&absolute)?;
    }
    let path = url.strip_prefix(PUBLIC)?;
    let request = query_url(&url, SearchEndpoint::Embed)?;
    let data = get(&request, "application/json", None, 128 * 1024)?.json()?;
    if data["provider_name"] != "SoundCloud" { return None; }
    let artist = text(&data["author_name"], path.split('/').nth(1)?);
    let title = data["title"].as_str()?;
    let title = search::embed_title(&format!("{}\0{}", title.replace('\0', ""), artist.replace('\0', "")));
    Some(json!({
        "id": format!("sc:{path}"), "platform": "soundcloud", "title": title, "artist": artist,
        "externalUrl": url, "soundCloudUrl": url, "artwork": artwork(&data["thumbnail_url"]), "durationMs": 0
    }))
}

fn html(url: &str) -> String {
    get(url, "text/html", None, PAGE_LIMIT).filter(|reply| reply.status == 200)
        .map(|reply| String::from_utf8_lossy(&reply.body).into_owned()).unwrap_or_default()
}

fn hydration<'a>(page: &'a str, slug: &str) -> Option<(Value, String)> {
    let assignment = page.split_once("window.__sc_hydration")?.1.trim_start().strip_prefix('=')?.trim_start();
    let mut parser = serde_json::Deserializer::from_str(assignment).into_iter::<Value>();
    let rows = parser.next()?.ok()?;
    let rows = rows.as_array()?;
    let user = &rows.iter().find(|row| row["hydratable"] == "user")?["data"];
    if !user["permalink"].as_str()?.eq_ignore_ascii_case(slug) || identifier(&user["id"]).is_none() { return None; }
    let client = rows.iter().find(|row| row["hydratable"] == "apiClient")
        .and_then(|row| row["data"]["id"].as_str())
        .filter(|client| (8..=100).contains(&client.len()) && search::slug(client)).unwrap_or("");
    Some((user.clone(), client.to_owned()))
}

fn account_links(page: &str, slug: &str) -> Vec<String> {
    let path_prefix = format!("/{slug}/");
    let url_prefix = format!("{PUBLIC}{path_prefix}");
    page.split('<').filter_map(|tag| {
        let tag = tag.strip_prefix('a')?;
        if !tag.starts_with(char::is_whitespace) { return None; }
        let href = search::attribute(tag.split('>').next()?, "href")?;
        let url = if href.starts_with(&path_prefix) { format!("{PUBLIC}{href}") }
            else if href.starts_with(&url_prefix) { href.to_owned() } else { return None; };
        let url = canonical_link(&url)?;
        let tail = url.strip_prefix(&url_prefix)?;
        (!matches!(tail, "comments" | "spotlight" | "stations")).then_some(url)
    }).collect()
}

fn map_profile_page(rows: &[Value], user: &Value, slug: &str) -> Vec<Value> {
    let id = identifier(&user["id"]);
    let prefix = format!("{PUBLIC}/{slug}/");
    rows.iter().filter_map(|row| {
        if id.is_none() || identifier(&row["user"]["id"]) != id { return None; }
        let track = map_track(row, user, true)?;
        track["soundCloudUrl"].as_str()?.starts_with(&prefix).then_some(track)
    }).collect()
}

fn profile_pages(user: &Value, slug: &str, client: &str) -> Vec<Value> {
    let Some(id) = identifier(&user["id"]) else { return Vec::new(); };
    let route = format!("/users/{id}/tracks");
    let endpoint = format!("{API}{route}");
    let mut page = format!("{endpoint}?limit=50&linked_partitioning=1");
    let deadline = Instant::now() + Duration::from_secs(18);
    let mut seen = HashSet::new();
    let mut tracks = Vec::new();
    while seen.len() < 240 && Instant::now() < deadline {
        let Some(query) = page.strip_prefix(&endpoint).and_then(|part| part.strip_prefix('?')) else { break; };
        let sanitized = query.split('&').filter(|pair| !pair.starts_with("client_id=")).collect::<Vec<_>>().join("&");
        page = format!("{endpoint}?{sanitized}&client_id={}", encode_query(client));
        if !seen.insert(page.clone()) { break; }
        let Some(data) = get(&page, "application/json", None, 2 * 1024 * 1024).and_then(|reply| reply.json()) else { break; };
        let Some(rows) = data["collection"].as_array() else { break; };
        tracks.extend(map_profile_page(rows, user, slug));
        let Some(next) = data["next_href"].as_str() else { break; };
        page = if next.starts_with('/') { format!("{API}{next}") } else { next.to_owned() };
    }
    tracks
}

fn resolve_links(links: &[String]) -> Vec<Value> {
    links.chunks(8).flat_map(|batch| std::thread::scope(|scope| {
        let results: Vec<_> = batch.iter().map(|link| scope.spawn(move || resolve(link))).collect();
        results.into_iter().filter_map(|thread| thread.join().ok().flatten()).collect::<Vec<_>>()
    })).collect()
}

fn artist_catalog(slug: &str) -> Vec<Value> {
    if slug.len() > 100 || !search::slug(slug) { return Vec::new(); }
    let slug = slug.to_ascii_lowercase();
    let (page, popular) = std::thread::scope(|scope| {
        let listing = scope.spawn(|| html(&format!("{PUBLIC}/{slug}/tracks")));
        let popular = html(&format!("{PUBLIC}/{slug}/popular-tracks"));
        (listing.join().unwrap_or_default(), popular)
    });
    let (user, client) = hydration(&page, &slug).or_else(|| hydration(&popular, &slug)).unwrap_or_default();
    let mut tracks = if client.is_empty() { Vec::new() } else { profile_pages(&user, &slug, &client) };
    let mut seen = HashSet::new();
    tracks.reverse();
    tracks.retain(|row| seen.insert(text(&row["soundCloudUrl"], "").to_owned()));
    tracks.reverse();
    tracks.sort_by(|left, right| number(&right["plays"]).total_cmp(&number(&left["plays"])));
    let links: Vec<_> = account_links(&popular, &slug).into_iter().chain(account_links(&page, &slug))
        .filter(|link| seen.insert(link.clone())).take(48).collect();
    for mut track in resolve_links(&links) {
        track["artistArtwork"] = json!(artwork(&user["avatar_url"]));
        tracks.push(track);
    }
    tracks
}

fn normalize(value: &str) -> String {
    value.to_lowercase().split(|ch: char| !ch.is_alphanumeric()).filter(|word| !word.is_empty()).collect::<Vec<_>>().join(" ")
}

fn search_catalog(query: &str, official: bool) -> Vec<Value> {
    if canonical_link(query).is_some() { return resolve(query).into_iter().collect(); }
    let query = query.trim();
    if query.is_empty() || query.encode_utf16().count() > 300 { return Vec::new(); }
    if let Ok(token) = std::env::var("YOUTIFY_SOUNDCLOUD_ACCESS_TOKEN") {
        if !token.is_empty() {
            if let Some(data) = query_url(query, SearchEndpoint::Api)
                .and_then(|url| get(&url, "application/json", Some(&token), 2 * 1024 * 1024))
                .and_then(|reply| reply.json())
            {
                if let Some(tracks) = data.as_array().or_else(|| data["collection"].as_array()) {
                    return tracks.iter().filter_map(|track| map_track(track, &track["user"], false)).collect();
                }
            }
        }
    }
    if official { return Vec::new(); }
    let Some(url) = query_url(query, SearchEndpoint::Public) else { return Vec::new(); };
    let tracks = resolve_links(&search::public_links(&html(&url)));
    let mut entries = vec![normalize(query)];
    for track in &tracks {
        entries.push(normalize(text(&track["title"], "")));
        entries.push(normalize(text(&track["artist"], "")));
    }
    search::rank_search_rows(&entries.join("\0")).unwrap_or_default().split(',')
        .filter_map(|index| index.parse::<usize>().ok().and_then(|index| tracks.get(index).cloned())).collect()
}

pub fn run() {
    let result = (|| -> io::Result<()> {
        let mut bytes = Vec::new();
        io::stdin().lock().take(16 * 1024).read_to_end(&mut bytes)?;
        let input: Value = serde_json::from_slice(&bytes).map_err(io::Error::other)?;
        let query = text(&input["query"], "");
        let rows = if input["mode"] == "artist" { artist_catalog(query) } else { search_catalog(query, input["official"] == true) };
        serde_json::to_writer(io::stdout(), &rows).map_err(io::Error::other)
    })();
    if let Err(error) = result {
        eprintln!("{error}");
        std::process::exit(1);
    }
}
