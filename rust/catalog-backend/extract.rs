use serde_core::de::{DeserializeSeed, Deserializer, MapAccess, SeqAccess, Visitor};
use serde_json::{Value, value::RawValue};
use std::fmt;

// Walk in wire order. A Value for the whole response would sort object keys.
struct Scan<'a,'de> {
    video: bool,
    rows: &'a mut Vec<&'de RawValue>,
}

impl<'de> DeserializeSeed<'de> for &mut Scan<'_,'de> {
    type Value = ();
    fn deserialize<D: Deserializer<'de>>(self, d: D) -> Result<(), D::Error> {
        d.deserialize_any(self)
    }
}

impl<'de> Visitor<'de> for &mut Scan<'_,'de> {
    type Value = ();
    fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.write_str("catalog response")
    }
    fn visit_unit<E>(self) -> Result<(), E> { Ok(()) }
    fn visit_bool<E>(self, _: bool) -> Result<(), E> { Ok(()) }
    fn visit_str<E>(self, _: &str) -> Result<(), E> { Ok(()) }
    fn visit_i64<E>(self, _: i64) -> Result<(), E> { Ok(()) }
    fn visit_u64<E>(self, _: u64) -> Result<(), E> { Ok(()) }
    fn visit_f64<E>(self, _: f64) -> Result<(), E> { Ok(()) }
    fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<(), A::Error> {
        while seq.next_element_seed(&mut *self)?.is_some() {}
        Ok(())
    }
    fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<(), A::Error> {
        let start = self.rows.len();
        let mut first = None;
        let mut second = None;
        while let Some(key) = map.next_key::<String>()? {
            match (self.video, key.as_str()) {
                (true, "compactVideoRenderer") | (false, "musicResponsiveListItemRenderer") =>
                    first = map.next_value::<Option<&'de RawValue>>()?,
                (true, "videoRenderer") => second = map.next_value::<Option<&'de RawValue>>()?,
                _ => map.next_value_seed(&mut *self)?,
            }
        }
        // Parent renderers precede their children, compact before regular.
        for item in [second, first].into_iter().flatten() {
            if item.get().starts_with('{') { self.rows.insert(start, item); }
        }
        Ok(())
    }
}

// Borrow the original JSON slices. Parse one renderer at a time, dropping
// its menus, thumbnails and navigation data before decoding the next.
pub fn collect(bytes: &[u8], video: bool) -> serde_json::Result<Vec<Value>> {
    raw(bytes,video)?.into_iter().map(|r| serde_json::from_str(r.get())).collect()
}
pub fn raw(bytes: &[u8], video: bool) -> serde_json::Result<Vec<&RawValue>> {
    let mut rows = Vec::new();
    let mut decoder = serde_json::Deserializer::from_slice(bytes);
    Scan { video, rows: &mut rows }.deserialize(&mut decoder)?;
    decoder.end()?;
    Ok(rows)
}
