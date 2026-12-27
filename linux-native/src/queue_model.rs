// Shared by the GTK and Win32 queue panels. A slot always refers to playback order.
fn normalize(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for ch in s.chars().flat_map(char::to_lowercase) {
        match ch {
            'ё' => out.push('е'),
            '’' | 'ʼ' | '\'' => (),
            c if c.is_alphanumeric() => out.push(c),
            _ if !out.is_empty() && !out.ends_with(' ') => out.push(' '),
            _ => (),
        }
    }
    out
}

struct Term {
    field: Option<usize>,
    value: String,
    exclude: bool,
}
pub struct Query {
    terms: Vec<Term>,
    range: Option<(usize, usize)>,
}
impl Query {
    pub fn new(input: &str) -> Self {
        let mut range = None;
        let mut terms = Vec::new();
        let mut quoted = false;
        let mut token = String::new();
        for c in input.chars().chain(['\0']) {
            if c == '"' {
                quoted = !quoted;
                continue;
            }
            if c != '\0' && (quoted || !c.is_whitespace()) {
                token.push(c);
                continue;
            }
            if token.is_empty() {
                continue;
            }
            let word = std::mem::take(&mut token);
            if let Some(n) = word.strip_prefix('#') {
                let (a, b) = n.split_once('-').unwrap_or((n, n));
                if let (Ok(a), Ok(b)) = (a.parse::<usize>(), b.parse::<usize>()) {
                    range = Some((a.min(b), a.max(b)));
                    continue;
                }
            }
            let exclude = word.starts_with('-');
            let raw = word.strip_prefix('-').unwrap_or(&word);
            let (field, value) = match raw.split_once(':') {
                Some((k, v)) => match k.to_lowercase().as_str() {
                    "title" | "трек" | "название" => (Some(0), v),
                    "artist" | "исполнитель" | "автор" => (Some(1), v),
                    "album" | "альбом" => (Some(2), v),
                    _ => (None, raw),
                },
                _ => (None, raw),
            };
            let value = normalize(value).trim().to_owned();
            if !value.is_empty() {
                terms.push(Term {
                    field,
                    value,
                    exclude,
                })
            }
        }
        Self { terms, range }
    }
    pub fn matches(&self, slot: usize, key: &str) -> bool {
        self.range
            .is_none_or(|(a, b)| (a..=b).contains(&(slot + 1)))
            && self.terms.iter().all(|t| {
                let inside = match t.field {
                    Some(n) => key.split('\0').nth(n).is_some_and(|s| s.contains(&t.value)),
                    None => key.contains(&t.value),
                };
                inside != t.exclude
            })
    }
}
pub fn search_key(title: &str, artist: &str, album: &str) -> String {
    format!(
        "{}\0{}\0{}",
        normalize(title),
        normalize(artist),
        normalize(album)
    )
}
#[test]
fn field_queries() {
    let key = search_key("Inside Out", "The Band", "Live");
    for ok in [
        "#4-7 автор:\"The Band\" трек:inside",
        "album:live -title:live",
        "\"inside out\" #7-4",
    ] {
        assert!(Query::new(ok).matches(4, &key));
    }
    for bad in [
        "#1-4",
        "title:band",
        "-альбом:live",
        "\"out the\"",
        "artist:inside",
    ] {
        assert!(!Query::new(bad).matches(4, &key));
    }
}
pub fn clock(ms: u64) -> String {
    let seconds = ms / 1000;
    match seconds {
        0 => "—".into(),
        1..=3599 => format!("{}:{:02}", seconds / 60, seconds % 60),
        _ => format!(
            "{}:{:02}:{:02}",
            seconds / 3600,
            seconds / 60 % 60,
            seconds % 60
        ),
    }
}

pub fn total(durations: impl Iterator<Item = u64>) -> String {
    let mut missing = false;
    let mut sum = 0u64;
    for ms in durations {
        missing |= ms == 0;
        sum = sum.saturating_add(ms);
    }
    if sum == 0 {
        return String::new();
    }
    format!(" · {}{}", clock(sum), if missing { "+" } else { "" })
}

#[test]
fn queue_queries() {
    let key = search_key("Don't Stop", "AC/DC", "Всё ещё");
    assert!(Query::new("ЕЩЕ don’t DC #74").matches(73, &key));
    assert!(!Query::new("#73").matches(73, &key));
    assert!(!Query::new("ЕЩЁ другой").matches(73, &key));
    assert!(Query::new("  ").matches(0, &key));
    assert_eq!(total([60000, 1000, 0].into_iter()), " · 1:01+");
    assert_eq!(total([0].into_iter()), "");
    assert_eq!(clock(3661000), "1:01:01");
}
