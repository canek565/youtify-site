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

pub struct Query {
    terms: Vec<String>,
    number: Option<usize>,
}

impl Query {
    pub fn new(input: &str) -> Self {
        let mut number = None;
        let mut terms = Vec::new();
        for word in input.split_whitespace() {
            if let Some(n) = word.strip_prefix('#').and_then(|s| s.parse().ok()) {
                number = Some(n);
            } else {
                terms.extend(normalize(word).split_whitespace().map(str::to_owned));
            }
        }
        Self { terms, number }
    }

    pub fn matches(&self, slot: usize, key: &str) -> bool {
        self.number.is_none_or(|n| n == slot + 1)
            && self.terms.iter().all(|word| key.contains(word))
    }
}

pub fn search_key(title: &str, artist: &str, album: &str) -> String {
    normalize(&format!("{title} {artist} {album}"))
}

pub fn clock(ms: u64) -> String {
    let seconds = ms / 1000;
    match seconds {
        0 => "—".into(),
        1..=3599 => format!("{}:{:02}", seconds / 60, seconds % 60),
        _ => format!("{}:{:02}:{:02}", seconds / 3600, seconds / 60 % 60, seconds % 60),
    }
}

pub fn total(durations: impl Iterator<Item = u64>) -> String {
    let mut missing = false;
    let mut sum = 0u64;
    for ms in durations {
        missing |= ms == 0;
        sum = sum.saturating_add(ms);
    }
    if sum == 0 { return String::new(); }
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
