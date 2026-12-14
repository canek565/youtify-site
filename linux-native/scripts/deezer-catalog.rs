use serde_json::{Value, json};
use std::{collections::{HashMap, HashSet}, env, io::{self, Read}};

use super::catalog_http as http;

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

fn mapped(items: &Value, mode: &str) -> Vec<Value> {
    items.as_array().into_iter().flatten().filter_map(|item| {
        let id = id(item)?;
        match mode {
            "artists" | "related" => artist(item, &id, mode == "related"),
            _ => track(item, &id, mode == "top"),
        }
    }).collect()
}


fn request(path: &str) -> io::Result<Value> {
    let url = format!("https://api.deezer.com/{path}");
    let response = http::get(&["api.deezer.com"], &url, "application/json", None, 4 * 1024 * 1024)
        .ok_or_else(|| io::Error::other("Deezer is unavailable"))?;
    let status = response.status;
    response.json().ok_or_else(|| io::Error::other(format!("Deezer response: {status}")))
}

fn genre_seeds(genre: &str) -> Option<(u32, &'static [&'static str])> {
    Some(match genre {
        "rock" => (152, &["Foo Fighters", "AC/DC", "Nirvana"]),
        "electronic" => (106, &["The Prodigy", "Justice", "Daft Punk"]),
        "hiphop" => (116, &["Nas", "Kendrick Lamar", "A Tribe Called Quest"]),
        "lofi" => (0, &["Jinsang", "idealism", "Nujabes", "Kupla", "eevee", "SwuM"]),
        "pop" => (132, &["Dua Lipa", "Rihanna", "The Weeknd"]),
        "jazz" => (129, &["Miles Davis", "John Coltrane", "Bill Evans"]),
        "trap" => (0, &["Future", "Young Thug", "Gucci Mane", "21 Savage", "Metro Boomin", "Migos"]),
        "indie" => (0, &["Alvvays", "Big Thief", "Japanese Breakfast", "The Strokes", "Beach House", "Soccer Mommy"]),
        _ => return None,
    })
}

fn unique<T>(items: impl IntoIterator<Item = T>, key: impl Fn(&T) -> String, limit: usize) -> Vec<T> {
    let mut seen = HashSet::new();
    items.into_iter().filter(|item| seen.insert(key(item))).take(limit).collect()
}

fn album_id(row: &Value) -> Option<String> {
    id(&row["album"]).filter(|id| id.bytes().all(|byte| byte.is_ascii_digit()))
}

fn album_genre(id: &str) -> Option<Value> {
    let result = request(&format!("album/{id}")).ok()?;
    result["genres"]["data"].as_array()?.iter()
        .find(|genre| self::id(genre).is_some() && !text(&[&genre["name"]], "").is_empty()).cloned()
}

fn with_track_genres(name: &str, raw: &Value, tracks: Vec<Value>, artists: Vec<Value>) -> Value {
    let rows = raw.as_array().map(Vec::as_slice).unwrap_or_default();
    let albums = unique(rows.iter().filter_map(album_id), |id| id.clone(), 2);
    let metadata = std::thread::scope(|scope| {
        let pending: Vec<_> = albums.iter().map(|id| scope.spawn(move || album_genre(id))).collect();
        pending.into_iter().map(|worker| worker.join().unwrap_or_default()).collect::<Vec<_>>()
    });
    let genres: HashMap<_, _> = albums.into_iter().zip(metadata).filter_map(|(id, genre)| Some((id, genre?))).collect();
    let mut genre_order: Vec<(&Value, usize)> = Vec::new();
    let mut by_track = HashMap::new();
    for row in rows {
        let Some(genre) = album_id(row).and_then(|id| genres.get(&id)) else { continue; };
        if let Some(entry) = genre_order.iter_mut().find(|(candidate, _)| *candidate == genre) { entry.1 += 1; }
        else { genre_order.push((genre, 1)); }
        if let Some(track_id) = id(row) { by_track.insert(format!("dz:{track_id}"), genre); }
    }
    genre_order.sort_by_key(|(_, count)| std::cmp::Reverse(*count));
    let primary = genre_order.first().map(|(genre, _)| *genre);
    let tracks: Vec<_> = tracks.into_iter().map(|mut track| {
        if let Some(genre) = track["id"].as_str().and_then(|id| by_track.get(id).copied()).or(primary) {
            track["mixGenre"] = genre.clone();
        }
        track
    }).collect();
    let mut bundle = json!({ "name": name, "tracks": tracks, "artists": artists });
    if let Some(genre) = primary { bundle["genre"] = genre.clone(); }
    bundle
}

fn recommendation_bundle(name: &str, with_genres: bool) -> Option<Value> {
    let found = request(&format!("search/artist?q={}&limit=1", http::query_value(name))).ok()?;
    let id = id(&found["data"][0]).filter(|id| id.bytes().all(|byte| byte.is_ascii_digit()))?;
    let (top, related) = std::thread::scope(|scope| {
        let top = scope.spawn(|| request(&format!("artist/{id}/top?limit=6")).ok());
        let related = request(&format!("artist/{id}/related?limit=6")).ok();
        (top.join().unwrap_or_default(), related)
    });
    let tracks = top.as_ref().map(|result| mapped(&result["data"], "top")).unwrap_or_default();
    let artists = related.as_ref().map(|result| mapped(&result["data"], "related")).unwrap_or_default();
    if let Some(top) = top.filter(|_| with_genres) {
        return Some(with_track_genres(name, &top["data"], tracks, artists));
    }
    Some(json!({ "name": name, "tracks": tracks, "artists": artists }))
}

fn genre_discovery(input: &Value) -> Value {
    let Some(genre) = input["discoveryGenre"].as_u64().filter(|id| (1..=999999).contains(id)) else {
        return json!({"tracks":[]});
    };
    let listing = request(&format!("genre/{genre}/artists?limit=50")).unwrap_or_default();
    let mut ids: Vec<_> = listing["data"].as_array().into_iter().flatten()
        .filter_map(id).filter(|key| !key.is_empty() && key.bytes().all(|b| b.is_ascii_digit())).collect();
    if ids.is_empty() { return json!({"tracks":[]}); }
    let start = input["offset"].as_u64().unwrap_or(0) as usize % ids.len();
    ids.rotate_left(start);
    let tracks = std::thread::scope(|scope| {
        let jobs: Vec<_> = ids.into_iter().take(4).map(|artist| scope.spawn(move || {
            let result = request(&format!("artist/{artist}/top?limit=6")).ok()?;
            Some(mapped(&result["data"], "top"))
        })).collect();
        jobs.into_iter().filter_map(|job| job.join().ok().flatten()).flatten().collect::<Vec<_>>()
    });
    json!({"tracks":tracks})
}

fn artist_releases(name: &str) -> Value {
    let name = name.trim();
    if name.is_empty() || name.len() > 512 { return json!([]); }
    let query = http::query_value(name);
    let Ok(result) = request(&format!("search/album?q={query}&limit=100")) else { return json!([]) };
    let key = |s: &str| s.to_lowercase().split_whitespace().collect::<Vec<_>>().join(" ");
    let owner = key(name);
    let mut seen = HashSet::new();
    Value::Array(result["data"].as_array().into_iter().flatten().filter_map(|item| {
        let title = item["title"].as_str()?;
        let count = item["nb_tracks"].as_u64()?;
        if count == 0 || key(item["artist"]["name"].as_str()?) != owner { return None; }
        let single = match item["record_type"].as_str()? {
            "single" => true,
            "album" | "ep" | "compile" => false,
            _ => return None,
        };
        if !seen.insert(key(title)) { return None; }
        Some(json!({"title":title, "count":count,"single":single}))
    }).collect())
}

fn recommendations(input: &Value) -> Value {
    if let Some(name) = input["releaseArtist"].as_str() { return artist_releases(name); }
    if input.get("discoveryGenre").is_some() { return genre_discovery(input); }
    let with_genres = input["mixArtists"].is_array();
    let names: Vec<String> = if let Some(genre) = input.as_str() {
        let Some((id, seeds)) = genre_seeds(genre) else { return json!({ "artists": [], "tracks": [] }); };
        let names = (id != 0).then(|| request(&format!("genre/{id}/artists?limit=20")).ok()).flatten()
            .and_then(|listing| listing["data"].as_array().cloned()).unwrap_or_default();
        let mut names: Vec<_> = names.iter().filter_map(|artist| artist["name"].as_str())
            .filter(|name| !name.is_empty()).take(6).map(str::to_owned).collect();
        let count = if names.is_empty() { seeds.len() } else { 2 };
        names.extend(seeds.iter().take(count).map(|name| (*name).to_owned()));
        names
    } else {
        let Some(names) = input.as_array().or_else(|| input["mixArtists"].as_array()) else {
            return json!({ "artists": [], "tracks": [] });
        };
        names.iter().filter_map(Value::as_str).map(str::to_owned).collect()
    };
    let names = unique(names.iter().map(|name| name.trim()).filter(|name| !name.is_empty()),
        |name| (*name).to_owned(), 8);
    let groups: Vec<_> = std::thread::scope(|scope| {
        let pending: Vec<_> = names.into_iter().map(|name| scope.spawn(move || recommendation_bundle(name, with_genres))).collect();
        pending.into_iter().filter_map(|worker| worker.join().ok().flatten()).collect()
    });
    let tracks = unique(groups.iter().flat_map(|group| group["tracks"].as_array().into_iter().flatten()), |track| {
        format!("{}|{}", text(&[&track["title"]], "").trim().to_lowercase(),
            text(&[&track["artist"]], "").trim().to_lowercase())
    }, 60);
    let artists = unique(groups.iter().flat_map(|group| group["artists"].as_array().into_iter().flatten()), |artist| {
        let name = text(&[&artist["name"]], "").to_lowercase();
        name.strip_prefix("the ").unwrap_or(&name).trim().to_owned()
    }, 16);
    json!({ "groups": groups, "tracks": tracks, "artists": artists })
}

fn site_catalog(raw: &Value) -> Value {
    Value::Array(mapped(raw, "tracks").into_iter().enumerate().map(|(i,t)| {
        let preview = text(&[&t["previewUrl"]], "");
        let (c1,c2) = if i % 2 == 0 { ("#ff3b46","#7a1330") } else { ("#1ed760","#0a5b2c") };
        json!({
            "id":t["id"], "title":t["title"], "artist":t["artist"], "album":t["album"],
            "artwork":t["artwork"], "artistArtwork":text(&[&t["artistArtwork"]],""),
            "preview":preview, "url":preview, "platforms":["deezer"], "genre":"", "c1":c1,"c2":c2
        })
    }).collect())
}

fn dispatch() -> io::Result<()> {
    let mode = env::args().nth(2).ok_or(io::ErrorKind::InvalidInput)?;
    let mut bytes = Vec::new();
    io::stdin().lock().read_to_end(&mut bytes)?;
    let input: Value = serde_json::from_slice(&bytes).map_err(io::Error::other)?;
    let output = match mode.as_str() {
        "artists" | "related" | "tracks" | "top" => json!(mapped(&input, &mode)),
        "search-artists" | "search-tracks" => {
            let query = http::query_value(text(&[&input["query"]], ""));
            let (path, mapping) = if mode == "search-artists" {
                (format!("search/artist?q={query}&limit=20"), "artists")
            } else {
                let index = input["index"].as_u64().unwrap_or(0);
                let limit = input["limit"].as_u64().unwrap_or(100).clamp(1, 100);
                (format!("search?q={query}&limit={limit}&index={index}"), "tracks")
            };
            json!(mapped(&request(&path)?["data"], mapping))
        }
        "site-rows" => site_catalog(&input),
        "site-search" => {
            let query = http::query_value(text(&[&input["query"]], "The Prodigy"));
            site_catalog(&request(&format!("search?q={query}&limit=100&index=0"))?["data"])
        }
        "recommendations" => recommendations(&input),
        _ => return Err(io::ErrorKind::InvalidInput.into())
    };
    serde_json::to_writer(io::stdout(), &output).map_err(io::Error::other)
}

pub fn run() {
    if let Err(error) = dispatch() {
        eprintln!("{error}");
        std::process::exit(1);
    }
}
