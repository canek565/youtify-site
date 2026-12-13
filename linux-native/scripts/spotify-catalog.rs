use serde_json::{Value, json};
use std::io::{self, Read};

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

fn dispatch() -> io::Result<()> {
    let mut bytes = Vec::new();
    io::stdin().lock().read_to_end(&mut bytes)?;
    let input: Value = serde_json::from_slice(&bytes).map_err(io::Error::other)?;
    let page = &input["page"];
    let tracks: Vec<_> = page["items"].as_array().into_iter().flatten().filter_map(track).collect();
    let next_offset = page["next"].as_str().filter(|link| !link.is_empty())
        .and_then(|_| input["offset"].as_u64())
        .and_then(|offset| offset.checked_add(10)).filter(|offset| *offset <= 1000);
    serde_json::to_writer(io::stdout(), &json!({"tracks":tracks,"nextOffset":next_offset}))
        .map_err(io::Error::other)
}

pub fn run() {
    if let Err(error) = dispatch() {
        eprintln!("{error}");
        std::process::exit(1);
    }
}
