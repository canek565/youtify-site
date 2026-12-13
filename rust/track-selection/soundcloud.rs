#[cfg(target_arch = "wasm32")]
use std::cell::RefCell;
use std::collections::HashSet;

#[cfg(target_arch = "wasm32")]
use super::prepare_rows;

#[cfg(target_arch = "wasm32")]
const MAX_PAGE_BYTES: usize = 384 * 1024;
const MAX_TRACKS: usize = 10;
const PUBLIC_ROOT: &str = "https://soundcloud.com";

#[cfg(target_arch = "wasm32")]
#[derive(Default)]
struct SearchBuffers {
    input: Vec<u8>,
    output: Vec<u8>,
}

#[cfg(target_arch = "wasm32")]
thread_local! {
    static SEARCH: RefCell<SearchBuffers> = RefCell::new(SearchBuffers::default());
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn prepare_soundcloud_input(length: usize) -> *mut u8 {
    if length > MAX_PAGE_BYTES { return std::ptr::null_mut(); }
    SEARCH.with_borrow_mut(|buffers| prepare_rows(&mut buffers.input, length).cast())
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn soundcloud_output() -> *const u8 {
    SEARCH.with_borrow(|buffers| buffers.output.as_ptr())
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn run_soundcloud_search(action: u32, length: usize) -> usize {
    SEARCH.with_borrow_mut(|buffers| {
        let Some(input) = buffers.input.get(..length).and_then(|bytes| std::str::from_utf8(bytes).ok()) else {
            return 0;
        };
        let output = match action {
            0 => canonical_link(input),
            1 => query_url(input, SearchEndpoint::Public),
            2 => Some(public_links(input).join("\n")),
            3 => query_url(input, SearchEndpoint::Embed),
            4 => query_url(input, SearchEndpoint::Api),
            5 => rank_search_rows(input),
            6 => Some(embed_title(input)),
            _ => None,
        };
        buffers.output = output.unwrap_or_default().into_bytes();
        buffers.output.len()
    })
}

pub(super) fn slug(value: &str) -> bool {
    !value.is_empty() && value.bytes().all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-'))
}

fn track_path(value: &str) -> Option<&str> {
    let path = value.split(['?', '#']).next()?.strip_prefix('/')?;
    let path = path.strip_suffix('/').unwrap_or(path);
    let (artist, track) = path.split_once('/')?;
    const NON_TRACKS: &[&str] = &["sets", "tracks", "likes", "reposts", "followers", "following", "albums", "popular-tracks"];
    if !slug(artist) || !slug(track) || NON_TRACKS.iter().any(|item| track.eq_ignore_ascii_case(item)) {
        return None;
    }
    Some(path)
}

pub(super) fn canonical_link(value: &str) -> Option<String> {
    let value = value.trim();
    if value.len() > 500 || value.chars().any(char::is_control) { return None; }
    let (scheme, rest) = value.split_once("://")?;
    if !scheme.eq_ignore_ascii_case("https") { return None; }
    let (host, resource) = rest.split_once('/')?;
    let host = host.to_ascii_lowercase();
    if matches!(host.as_str(), "on.soundcloud.com" | "snd.sc") {
        let token = resource.split(['?', '#']).next()?.trim_end_matches('/');
        return (!token.is_empty() && token.bytes().all(|byte| byte.is_ascii_alphanumeric()))
            .then(|| format!("https://{host}/{token}"));
    }
    if !matches!(host.as_str(), "soundcloud.com" | "www.soundcloud.com" | "m.soundcloud.com") { return None; }
    track_path(&rest[rest.len() - resource.len() - 1..]).map(|track| format!("{PUBLIC_ROOT}/{track}"))
}

pub(super) enum SearchEndpoint { Public, Embed, Api }

pub(super) fn query_url(input: &str, endpoint: SearchEndpoint) -> Option<String> {
    let input = input.trim();
    if input.is_empty() || input.len() > 1200 { return None; }
    let (prefix, suffix) = match endpoint {
        SearchEndpoint::Public => ("https://soundcloud.com/search/sounds?q=", ""),
        SearchEndpoint::Embed => ("https://soundcloud.com/oembed?format=json&url=", ""),
        SearchEndpoint::Api => ("https://api.soundcloud.com/tracks?q=", "&limit=20&access=playable"),
    };
    let encoded = if matches!(endpoint, SearchEndpoint::Embed) {
        encode_query(&canonical_link(input)?)
    } else {
        encode_query(input)
    };
    Some(format!("{prefix}{encoded}{suffix}"))
}

pub(super) fn encode_query(query: &str) -> String {
    const HEX: &[u8] = b"0123456789ABCDEF";
    let mut result = String::new();
    for byte in query.bytes() {
        match byte {
            b' ' => result.push('+'),
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'*' => result.push(byte as char),
            _ => {
                result.push('%');
                result.push(HEX[(byte >> 4) as usize] as char);
                result.push(HEX[(byte & 15) as usize] as char);
            }
        }
    }
    result
}

fn tag_end(html: &str) -> Option<usize> {
    let mut quote = None;
    for (index, byte) in html.bytes().enumerate() {
        match (quote, byte) {
            (Some(open), next) if open == next => quote = None,
            (None, b'"' | b'\'') => quote = Some(byte),
            (None, b'>') => return Some(index),
            _ => {}
        }
    }
    None
}

pub(super) fn attribute<'a>(mut text: &'a str, wanted: &str) -> Option<&'a str> {
    while !text.is_empty() {
        text = text.trim_start();
        let name_end = text.find(|ch: char| ch.is_ascii_whitespace() || ch == '=').unwrap_or(text.len());
        let (name, rest) = text.split_at(name_end);
        text = rest.trim_start();
        let Some(value) = text.strip_prefix('=') else { continue };
        let value = value.trim_start();
        let quote = value.as_bytes().first().copied()?;
        let (value, remaining) = if matches!(quote, b'"' | b'\'') {
            let tail = &value[1..];
            let end = tail.find(quote as char)?;
            (&tail[..end], &tail[end + 1..])
        } else {
            let end = value.find(|ch: char| ch.is_ascii_whitespace()).unwrap_or(value.len());
            value.split_at(end)
        };
        if name.eq_ignore_ascii_case(wanted) { return Some(value); }
        text = remaining;
    }
    None
}

pub(super) fn public_links(mut html: &str) -> Vec<String> {
    let mut found = Vec::new();
    let mut seen = HashSet::new();
    let mut public_section = false;
    let mut heading = false;
    while let Some((_, tag)) = html.split_once('<') {
        if let Some(comment) = tag.strip_prefix("!--") {
            let Some((_, rest)) = comment.split_once("-->") else { break };
            html = rest;
            continue;
        }
        let Some(end) = tag_end(tag) else { break };
        html = &tag[end + 1..];
        let tag = tag[..end].trim();
        let name_end = tag.find(|ch: char| ch.is_ascii_whitespace()).unwrap_or(tag.len());
        let (name, attrs) = tag.split_at(name_end);
        let raw_end = if name.eq_ignore_ascii_case("script") { Some("</script") }
            else if name.eq_ignore_ascii_case("style") { Some("</style") } else { None };
        if let Some(closing) = raw_end {
            let Some(offset) = html.as_bytes().windows(closing.len())
                .position(|bytes| bytes.eq_ignore_ascii_case(closing.as_bytes())) else { break };
            html = &html[offset..];
            continue;
        }
        if name.eq_ignore_ascii_case("noscript") { public_section = true; }
        if name.eq_ignore_ascii_case("/noscript") { public_section = false; heading = false; }
        if !public_section { continue; }
        if name.eq_ignore_ascii_case("h2") { heading = true; }
        if name.eq_ignore_ascii_case("/h2") { heading = false; }
        if heading && name.eq_ignore_ascii_case("a") {
            heading = false;
            let Some(track) = attribute(attrs, "href").and_then(track_path) else { continue };
            if seen.insert(track) {
                found.push(format!("{PUBLIC_ROOT}/{track}"));
                if found.len() == MAX_TRACKS { break; }
            }
        }
    }
    found
}

pub(super) fn rank_search_rows(input: &str) -> Option<String> {
    let mut parts = input.split('\0');
    let query = parts.next()?;
    let fields: Vec<_> = parts.take(40).collect();
    let mut ranks: Vec<_> = fields.chunks_exact(2).enumerate().map(|(index, item)| {
        let (title, artist) = (item[0], item[1]);
        let compound = query == format!("{artist} {title}") || query == format!("{title} {artist}");
        (index, if compound { 2 } else { u8::from(query == title) })
    }).collect();
    ranks.sort_by_key(|&(_, score)| std::cmp::Reverse(score));
    Some(ranks.into_iter().map(|(index, _)| index.to_string()).collect::<Vec<_>>().join(","))
}

pub(super) fn embed_title(input: &str) -> String {
    let Some((title, artist)) = input.split_once('\0') else { return input.to_string() };
    title.strip_suffix(&format!(" by {artist}")).unwrap_or(title).to_string()
}
