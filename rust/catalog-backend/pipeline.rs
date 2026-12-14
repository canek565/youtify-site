use super::{extract, list, map, s, V};

fn label(value: &str) -> bool {
    let lower = value.trim_start().to_ascii_lowercase();
    ["official","lyric","lyrics","audio","music video","video clip","hd","hq","4k","visualizer","live"]
        .iter().any(|prefix| lower.strip_prefix(prefix).is_some_and(|rest| {
            !rest.starts_with(|c: char| c.is_ascii_alphanumeric() || c == '_')
        }))
}

pub fn clean_title(title: &str) -> String {
    let title = title.replace("\\&", "&");
    let mut rest = title.as_str();
    let mut result = String::new();
    while let Some(open) = rest.find(['(', '[']) {
        result.push_str(&rest[..open]);
        rest = &rest[open..];
        let Some(close) = rest.find([')', ']']) else { break };
        if label(&rest[1..close]) {
            result.truncate(result.trim_end().len());
            rest = &rest[close+1..];
        } else {
            result.push_str(&rest[..1]);
            rest = &rest[1..];
        }
    }
    result.push_str(rest);
    result.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn decode_hex(html: &str) -> String {
    let mut out = String::with_capacity(html.len());
    let mut chars = html.chars();
    while let Some(c) = chars.next() {
        if c == '\\' && chars.as_str().starts_with('x') {
            let mut probe = chars.clone();
            probe.next();
            let hex = |c: char| c.to_digit(16);
            if let (Some(a),Some(b)) = (probe.next().and_then(hex),probe.next().and_then(hex)) {
                out.push((16*a+b) as u8 as char);
                chars = probe;
                continue;
            }
        }
        out.push(c);
    }
    out
}

fn embedded(html: &[u8]) -> Option<Vec<V>> {
    let decoded = decode_hex(std::str::from_utf8(html).ok()?);
    let pos = decoded.find("musicResponsiveListItemRenderer")?;
    let prefix = decoded[..pos].rfind("data: ")?;
    let (_, body) = decoded[prefix..].split_once('\'')?;
    // Consume exactly one JSON document, ignoring the enclosing script.
    let mut docs = serde_json::Deserializer::from_str(body).into_iter::<serde_core::de::IgnoredAny>();
    docs.next()?.ok()?;
    extract::collect(&body.as_bytes()[..docs.byte_offset()], false).ok()
}

fn formats(bytes: &[u8]) -> Option<V> {
    let data: V = serde_json::from_slice(bytes).ok()?;
    let streaming = &data["streamingData"];
    let audio = ["formats", "adaptiveFormats"].iter()
        .flat_map(|key| list(&streaming[*key]))
        .filter(|item| s(&item["url"]).starts_with("https://") && s(&item["mimeType"]).starts_with("audio/"))
        .cloned().collect();
    Some(V::Array(audio))
}

pub fn process(kind: u32, bytes: &[u8]) -> Option<V> {
    if kind == 10 { return formats(bytes); }
    let video = matches!(kind,6|9);
    let rows = if kind == 7 { embedded(bytes)? } else { extract::collect(bytes, video).ok()? };
    if kind <= 6 { return Some(V::Array(rows)); }
    Some(map(if video {2} else {1}, &rows, &V::Null))
}
