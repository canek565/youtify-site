use serde_json::{Value, json};
use std::{io::{self, Read}, time::{SystemTime, UNIX_EPOCH}};
use super::catalog_http as http;

fn text<'a>(value: &'a Value, default: &'a str) -> &'a str {
    value.as_str().filter(|text| !text.is_empty()).unwrap_or(default)
}

fn number(value: &Value) -> f64 {
    value.as_f64().or_else(|| value.as_str()?.trim().parse().ok())
        .filter(|value| value.is_finite()).unwrap_or(0.0)
}

fn track(item: &Value) -> Option<Value> {
    let id = item["id"].as_str().filter(|id| !id.is_empty())?;
    let artists: Vec<_> = item["artists"].as_array().into_iter().flatten()
        .map(|artist| artist["name"].clone()).collect();
    let artist = artists.iter().map(|name| name.as_str().unwrap_or("")).collect::<Vec<_>>().join(", ");
    let album = &item["album"];
    let url = format!("https://open.spotify.com/track/{id}");
    Some(json!({
        "id":format!("sp:{id}"), "platform":"spotify",
        "title":text(&item["name"], "Без названия"),
        "artist":if artist.is_empty() {"Неизвестный исполнитель"} else {artist.as_str()},
        "artistNames":artists, "album":text(&album["name"], ""),
        "artwork":text(&album["images"][0]["url"], ""),
        "durationMs":number(&item["duration_ms"]),
        "externalUrl":text(&item["external_urls"]["spotify"], &url),
        "previewUrl":item["preview_url"].as_str().filter(|url| !url.is_empty()),
        "popularity":number(&item["popularity"])
    }))
}

fn map_page(page: &Value, offset: u64) -> Value {
    let tracks: Vec<_> = page["items"].as_array().into_iter().flatten().filter_map(track).collect();
    let next_offset = page["next"].as_str().filter(|link| !link.is_empty())
        .and_then(|_| offset.checked_add(10)).filter(|offset| *offset <= 1000);
    json!({ "tracks": tracks, "nextOffset": next_offset })
}

fn milliseconds() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as u64
}

fn base64(source: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut result = String::with_capacity(source.len().div_ceil(3) * 4);
    for group in source.chunks(3) {
        let first = group[0];
        let second = group.get(1).copied().unwrap_or(0);
        let third = group.get(2).copied().unwrap_or(0);
        result.push(TABLE[(first >> 2) as usize] as char);
        result.push(TABLE[((first & 3) << 4 | second >> 4) as usize] as char);
        result.push(if group.len() > 1 { TABLE[((second & 15) << 2 | third >> 6) as usize] as char } else { '=' });
        result.push(if group.len() > 2 { TABLE[(third & 63) as usize] as char } else { '=' });
    }
    result
}

fn token(config: &Value) -> Result<Value, String> {
    let id = text(&config["spotifyClientId"], "").trim();
    let secret = text(&config["spotifyClientSecret"], "").trim();
    if id.is_empty() || secret.is_empty() {
        return Err("Укажи Spotify Client ID и Client Secret в настройках".into());
    }
    let basic = format!("Basic {}", base64(format!("{id}:{secret}").as_bytes()));
    let response = http::request(
        &["accounts.spotify.com"], "https://accounts.spotify.com/api/token", "application/json",
        Some(&basic), Some("grant_type=client_credentials"), 64 * 1024,
    ).ok_or("Не удалось подключиться к Spotify для авторизации")?;
    if matches!(response.status, 400 | 401) {
        return Err("Spotify отклонил Client ID или Client Secret".into());
    }
    if response.status != 200 { return Err(format!("Spotify авторизация: {}", response.status)); }
    let data = response.json().ok_or("Spotify вернул неверный ответ авторизации")?;
    let value = text(&data["access_token"], "");
    if value.is_empty() { return Err("Spotify не вернул токен доступа".into()); }
    let ttl = number(&data["expires_in"]);
    let ttl = if ttl > 0.0 { ttl } else { 3600.0 };
    Ok(json!({ "value": value, "expiresAt": milliseconds().saturating_add((ttl * 1000.0) as u64) }))
}

fn fetch_page(query: &str, offset: u64, market: &str, token: &Value) -> Result<http::Response, String> {
    let url = format!("https://api.spotify.com/v1/search?q={}&type=track&limit=10&offset={offset}&market={market}",
        http::query_value(query));
    let authorization = format!("Bearer {}", text(&token["value"], ""));
    http::request(&["api.spotify.com"], &url, "application/json", Some(&authorization), None, 2 * 1024 * 1024)
        .ok_or_else(|| "Не удалось подключиться к поиску Spotify".into())
}

fn search(input: &Value, test: bool) -> (Result<Value, String>, Option<Value>) {
    let query = if test { "track:Imagine" } else { text(&input["query"], "").trim() };
    let offset = if test { 0 } else { input["offset"].as_u64().unwrap_or(u64::MAX) };
    if query.is_empty() || offset > 1000 { return (Ok(map_page(&Value::Null, 0)), None); }
    let config = &input["config"];
    if !test && config["spotifyEnabled"] != true {
        return (Err("Spotify отключён в настройках".into()), None);
    }
    let market = text(&input["market"], "US");
    let market = if market.len() == 2 && market.bytes().all(|byte| byte.is_ascii_alphabetic()) { market } else { "US" };
    let cached = &input["cachedToken"];
    let mut active = None;
    let result = (|| {
        active = Some(if !test && !text(&cached["value"], "").is_empty()
            && cached["expiresAt"].as_u64().unwrap_or(0) > milliseconds().saturating_add(30_000) {
            cached.clone()
        } else { token(config)? });
        let mut response = fetch_page(query, offset, market, active.as_ref().unwrap())?;
        if response.status == 401 && !test {
            active = None;
            active = Some(token(config)?);
            response = fetch_page(query, offset, market, active.as_ref().unwrap())?;
        }
        match response.status {
            200 => {
                let data = response.json().ok_or("Spotify вернул неверный ответ поиска")?;
                Ok(map_page(&data["tracks"], offset))
            }
            401 => {
                active = None;
                Err("Spotify: срок действия токена истёк, попробуй ещё раз".into())
            }
            403 if String::from_utf8_lossy(&response.body).to_ascii_lowercase().contains("premium") =>
                Err("Spotify API требует активный Premium у владельца приложения. Без Premium поиск через Spotify недоступен — используй YouTube Music.".into()),
            403 => Err("Spotify не разрешил поиск для этих ключей. Проверь доступ в Spotify Developer Dashboard.".into()),
            429 => Err("Spotify временно ограничил запросы. Попробуй позже.".into()),
            status => Err(format!("Spotify поиск: {status}")),
        }
    })();
    (result, active)
}

fn dispatch() -> io::Result<()> {
    let mut bytes = Vec::new();
    io::stdin().lock().read_to_end(&mut bytes)?;
    let input: Value = serde_json::from_slice(&bytes).map_err(io::Error::other)?;
    let output = match input["mode"].as_str() {
        Some(mode @ ("search" | "test")) => {
            let test = mode == "test";
            let (result, token) = search(&input, test);
            let token = if test { None } else { token };
            match result {
                Ok(page) => json!({ "result": page, "token": token }),
                Err(error) => json!({ "error": error, "token": token }),
            }
        }
        _ => map_page(&input["page"], input["offset"].as_u64().unwrap_or(u64::MAX)),
    };
    serde_json::to_writer(io::stdout(), &output).map_err(io::Error::other)
}

pub fn run() {
    if let Err(error) = dispatch() {
        eprintln!("{error}");
        std::process::exit(1);
    }
}
