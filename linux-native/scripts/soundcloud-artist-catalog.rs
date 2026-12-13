use serde_json::{Value, json};
use std::{collections::HashMap, io::{self, Read}};

fn identifier(value: &Value) -> Option<u64> {
    value.as_u64().or_else(|| value.as_str()?.parse().ok())
}

fn text<'a>(value: &'a Value, fallback: &'a str) -> &'a str {
    value.as_str().filter(|value| !value.is_empty()).unwrap_or(fallback)
}

fn count(value: &Value) -> f64 {
    value.as_f64().or_else(|| value.as_str()?.trim().parse().ok())
        .filter(|value| value.is_finite()).unwrap_or(0.0)
}

fn map_artist_catalog(input: &Value) -> Vec<Value> {
    let slug = text(&input["slug"], "");
    let account = &input["account"];
    let Some(account_id) = identifier(&account["id"]) else { return Vec::new(); };
    let artist = text(&account["username"], slug);
    let mut positions = HashMap::new();
    let mut tracks = Vec::<Value>::new();

    for row in input["rows"].as_array().into_iter().flatten() {
        let track = &row["track"];
        let Some(path) = row["path"].as_str() else { continue; };
        let Some((owner, _)) = path.strip_prefix('/').and_then(|path| path.split_once('/')) else {
            continue;
        };
        let Some(title) = track["title"].as_str() else { continue; };
        if owner != slug || identifier(&track["user"]["id"]) != Some(account_id)
            || track["access"] == "blocked" || track["policy"] == "BLOCK"
        {
            continue;
        }

        let url = format!("https://soundcloud.com{path}");
        let entry = json!({
            "id": format!("sc:{path}"),
            "platform": "soundcloud",
            "title": title,
            "artist": text(&track["user"]["username"], artist),
            "externalUrl": url,
            "soundCloudUrl": url,
            "artwork": text(&row["artwork"], ""),
            "artistArtwork": text(&input["artistArtwork"], ""),
            "durationMs": count(&track["duration"]),
            "plays": count(&track["playback_count"])
        });
        if let Some(&index) = positions.get(path) {
            tracks[index] = entry;
        } else {
            positions.insert(path, tracks.len());
            tracks.push(entry);
        }
    }

    tracks.sort_by(|left, right| count(&right["plays"]).total_cmp(&count(&left["plays"])));
    tracks
}

fn dispatch() -> io::Result<()> {
    let mut bytes = Vec::new();
    io::stdin().lock().read_to_end(&mut bytes)?;
    let input: Value = serde_json::from_slice(&bytes).map_err(io::Error::other)?;
    serde_json::to_writer(io::stdout(), &map_artist_catalog(&input)).map_err(io::Error::other)
}

pub fn run() {
    if let Err(error) = dispatch() {
        eprintln!("{error}");
        std::process::exit(1);
    }
}
