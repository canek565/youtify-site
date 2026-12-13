use serde_json::{Value, json};
use std::{env, io::{self, Read}};

fn text<'a>(values: &[&'a Value], default: &'a str) -> &'a str {
    values.iter().filter_map(|value| value.as_str()).find(|value| !value.is_empty()).unwrap_or(default)
}

fn number(value: &Value) -> f64 {
    value.as_f64().or_else(|| value.as_str()?.trim().parse().ok()).filter(|n| n.is_finite()).unwrap_or(0.0)
}

fn id(item: &Value) -> Option<String> {
    let value = &item["id"];
    if let Some(id) = value.as_u64().filter(|id| *id > 0) { return Some(id.to_string()); }
    value.as_str().filter(|id| !id.is_empty()).map(str::to_owned)
}

fn artist(item: &Value, id: &str, related: bool) -> Option<Value> {
    let name = text(&[&item["name"]], "");
    if name.is_empty() { return None; }
    let artwork = if related { text(&[&item["picture_xl"], &item["picture_big"]], "") }
        else { text(&[&item["picture_xl"], &item["picture_big"], &item["picture_medium"]], "") };
    Some(json!({
        "id":format!("dza:{id}"), "name":name, "artwork":artwork,
        "popularity":number(&item["nb_fan"]), "trackIds":[],
        "externalUrl":text(&[&item["link"]], &format!("https://www.deezer.com/artist/{id}"))
    }))
}

fn track(item: &Value, id: &str, top: bool) -> Option<Value> {
    let artist = &item["artist"];
    let album = &item["album"];
    if top {
        if text(&[&item["preview"]], "").is_empty() { return None; }
    } else if text(&[&item["title"]], "").is_empty() || text(&[&artist["name"]], "").is_empty() {
        return None;
    }
    let mut output = json!({
        "id":format!("dz:{id}"), "platform":"deezer",
        "title":text(&[&item["title"]],"Без названия"),
        "artist":text(&[&artist["name"]],"Неизвестный исполнитель"),
        "album":text(&[&album["title"]],""),
        "artwork":text(&[&album["cover_xl"],&album["cover_big"],&artist["picture_xl"]],""),
        "durationMs":number(&item["duration"]) * 1000.0,
        "externalUrl":text(&[&item["link"]], &format!("https://www.deezer.com/track/{id}")),
        "popularity":50
    });
    let artwork = text(&[&artist["picture_xl"],&artist["picture_big"],&artist["picture_medium"]],"");
    if !artwork.is_empty() { output["artistArtwork"] = artwork.into(); }
    if let Some(preview) = item.get("preview") { output["previewUrl"] = preview.clone(); }
    Some(output)
}

fn dispatch() -> io::Result<()> {
    let mode = env::args().nth(2).ok_or(io::ErrorKind::InvalidInput)?;
    if !matches!(mode.as_str(), "artists" | "related" | "tracks" | "top") {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    let mut bytes = Vec::new();
    io::stdin().lock().read_to_end(&mut bytes)?;
    let input: Value = serde_json::from_slice(&bytes).map_err(io::Error::other)?;
    let records: Vec<_> = input.as_array().into_iter().flatten().filter_map(|item| {
        let id = id(item)?;
        match mode.as_str() {
            "artists" | "related" => artist(item, &id, mode == "related"),
            _ => track(item, &id, mode == "top"),
        }
    }).collect();
    serde_json::to_writer(io::stdout(), &records).map_err(io::Error::other)
}

pub fn run() {
    if let Err(error) = dispatch() {
        eprintln!("{error}");
        std::process::exit(1);
    }
}
