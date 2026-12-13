use std::cell::RefCell;
use std::collections::{HashMap, HashSet};

use super::prepare_rows;

thread_local! {
    static MIX_ROWS: RefCell<Vec<[u32; 8]>> = const { RefCell::new(Vec::new()) };
}

#[unsafe(no_mangle)]
pub extern "C" fn prepare_mix_rows(count: usize) -> *mut u32 {
    MIX_ROWS.with_borrow_mut(|rows| prepare_rows(rows, count).cast())
}

// Rows contain artist, genre, recording, flags, history position, popularity and related artist.
const LIKED: u32 = 1;
const HISTORY: u32 = 2;
const SUBSCRIBED: u32 = 4;
const CANDIDATE: u32 = 8;
const RECENT: u32 = 16;
const SAVED: u32 = 32;

fn build_tastes(rows: &[[u32; 8]]) -> (HashMap<u32, u32>, HashMap<u32, u32>) {
    let mut artists = HashMap::new();
    let mut genres = HashMap::new();
    for &[artist, genre, _, flags, position, plays, _, _] in rows {
        if flags & CANDIDATE != 0 { continue; }
        let weight = u32::from(flags & LIKED != 0) * 5
            + u32::from(flags & HISTORY != 0) * (if position < 8 { 8 } else { 3 })
            + u32::from(flags & SAVED != 0) * 3
            + u32::from(flags & HISTORY != 0) * plays.max(1).ilog2().min(5)
            + u32::from(flags & SUBSCRIBED != 0) * 3;
        if weight == 0 { continue; }
        *artists.entry(artist).or_insert(0u32) += weight;
        if genre != 0 { *genres.entry(genre).or_insert(0u32) += weight; }
    }
    (artists, genres)
}

#[unsafe(no_mangle)]
pub extern "C" fn select_mix_tastes(count: usize, limit: usize, by_genre: bool) -> usize {
    MIX_ROWS.with_borrow_mut(|storage| {
        let Some(rows) = storage.get_mut(..count) else { return 0 };
        let (artists, genres) = build_tastes(rows);
        let mut ranked: Vec<_> = if by_genre { genres } else { artists }.into_iter().collect();
        ranked.sort_unstable_by_key(|&(id, weight)| (std::cmp::Reverse(weight), id));
        let length = ranked.len().min(limit).min(rows.len());
        for (row, (id, _)) in rows.iter_mut().zip(ranked).take(length) { row[7] = id; }
        length
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn build_personal_playlist(count: usize, limit: usize, mode: u32, focus: u32) -> usize {
    MIX_ROWS.with_borrow_mut(|storage| {
        let Some(rows) = storage.get_mut(..count) else { return 0 };
        let (artists, genres) = build_tastes(rows);
        let mut remaining = Vec::new();
        for (index, &[artist, genre, recording, flags, _, popularity, related, _]) in rows.iter().enumerate() {
            if flags & CANDIDATE == 0 || (mode == 1 && genre != focus)
                || (mode == 2 && artist != focus && related != focus)
                || (mode == 3 && (flags & LIKED == 0 || flags & HISTORY != 0)) { continue; }
            let artist_weight = artists.get(&artist).or_else(|| artists.get(&related)).copied().unwrap_or(0);
            let genre_weight = genres.get(&genre).copied().unwrap_or(0);
            if mode == 0 && artist_weight == 0 && genre_weight == 0 { continue; }
            let score = i64::from(flags & (HISTORY | LIKED | SAVED) == 0) * 45 + i64::from(artist_weight.min(35)) * 4 + i64::from(genre_weight.min(50)) * 3
                + i64::from(popularity.min(100)) - i64::from(flags & RECENT != 0) * 180
                + i64::from(mode == 2 && artist == focus) * 60;
            remaining.push((index, artist, recording, score));
        }
        let mut used = HashSet::new();
        let mut artist_counts = HashMap::new();
        let mut last_artist = None;
        let mut length = 0;
        let artist_limit = if mode == 2 || mode == 3 { limit } else if mode == 0 && artists.len() >= 6 { 3 } else { 5 };
        while length < limit {
            let best = remaining.iter().enumerate().filter(|&(_, &(_, artist, recording, _))| {
                !used.contains(&recording) && artist_counts.get(&artist).copied().unwrap_or(0) < artist_limit
            }).max_by_key(|&(_, &(index, artist, _, score))| {
                (score - 35 * i64::from(last_artist == Some(artist)) -
                    14 * artist_counts.get(&artist).copied().unwrap_or(0) as i64, std::cmp::Reverse(index))
            }).map(|(index, _)| index);
            let Some(best) = best else { break };
            let (index, artist, recording, _) = remaining.swap_remove(best);
            used.insert(recording);
            *artist_counts.entry(artist).or_insert(0) += 1;
            last_artist = Some(artist);
            rows[length][7] = index as u32;
            length += 1;
        }
        length
    })
}
