let ranker;
let searchTitles;
let preparedLyricLines;
const MAX_WORD = 64;
const MAX_TITLE = 512;
const MAX_QUERY_WORDS = 48;

let initialization;
let compareCatalogRecording;

export const loadTrackRanker = () => initialization ??= fetch(new URL("./track-selection.wasm", import.meta.url))
  .then(response => {
    if (!response.ok) throw new Error("Track ranker unavailable");
    const imports = {catalog:{same_recording:(first,second)=>Number(Boolean(compareCatalogRecording?.(first,second)))}};
    if(WebAssembly.instantiateStreaming && response.headers?.get("content-type")?.toLowerCase()==="application/wasm")
      return WebAssembly.instantiateStreaming(response,imports);
    return response.arrayBuffer().then(bytes=>WebAssembly.instantiate(bytes,imports));
  })
  .then(({ instance }) => {
    ranker = instance.exports;
    globalThis[Symbol.for("youtify.track-engine")] = ranker;
    refreshMemoryViews();
  });

function refreshMemoryViews() {
  const buffer = ranker.memory.buffer;
  if (searchTitles?.buffer === buffer) return;
  searchTitles = new Uint32Array(buffer, ranker.search_title_buffer(), MAX_TITLE * 2);
}

export function parseLrcRows(lrc, offset) {
  if (!ranker?.parse_lrc || /[\uD800-\uDFFF]/u.test(lrc)) return null;
  const input = new TextEncoder().encode(lrc);
  const pointer = ranker.prepare_lrc(input.length);
  if (!pointer) return null;
  new Uint8Array(ranker.memory.buffer, pointer, input.length).set(input);
  const count = ranker.parse_lrc(input.length, offset);
  refreshMemoryViews();
  if (count < 0) return null;
  const rows = new Float64Array(ranker.memory.buffer, ranker.parsed_lrc_rows(), count * 3);
  const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
  return Array.from({ length: count }, (_, index) => {
    const row = index * 3;
    return { time: rows[row], text: decoder.decode(input.subarray(rows[row + 1], rows[row + 2])).trim() };
  });
}

export function timedLineIndex(lines, progress) {
  if (ranker?.current_lyric_line && lines.length) {
    if (preparedLyricLines !== lines) {
      const pointer = ranker.prepare_lyric_times(lines.length);
      if (pointer) {
        refreshMemoryViews();
        const times = new Float64Array(ranker.memory.buffer, pointer, lines.length);
        for (let index = 0; index < lines.length; index++) times[index] = lines[index].time;
        preparedLyricLines = lines;
      }
    }
    if (preparedLyricLines === lines) return ranker.current_lyric_line(lines.length, progress);
  }
  let left = 0;
  let right = lines.length;
  while (left < right) {
    const middle = Math.floor((left + right) / 2);
    if (lines[middle].time <= progress) left = middle + 1;
    else right = middle;
  }
  return left - 1;
}

export function pickLyricsRecord(records, albumMatches, distance) {
  if (records.length <= 1) return records[0];
  const count = records.length;
  const pointer = ranker?.prepare_lyrics_records?.(count);
  if (pointer) {
    refreshMemoryViews();
    const rows = new Float64Array(ranker.memory.buffer, pointer, count * 3);
    for (const [index, record] of records.entries()) {
      rows[index * 3] = Number(albumMatches(record));
      rows[index * 3 + 1] = distance(record);
      rows[index * 3 + 2] = Number(Boolean(record.syncedLyrics));
    }
    const index = ranker.choose_lyrics_record(count);
    if (index >= 0) return records[index];
  }
  return [...records].sort((a, b) => Number(albumMatches(b)) - Number(albumMatches(a)) ||
    distance(a) - distance(b) || Number(Boolean(b.syncedLyrics)) - Number(Boolean(a.syncedLyrics)))[0];
}

export function rankLyricsMatches(matches) {
  if(ranker?.ordered_lyrics && matches.length && matches.length<=65536)return scoreLyrics(matches,true);
  return scoreLyrics(matches,false).filter(item=>item.mode).sort((a,b)=>b.score-a.score);
}
function scoreLyrics(matches,ordered) {
  const count = matches.length;
  const pointer = count && ranker?.prepare_lyrics_matches?.(count);
  if (pointer) {
    const rows = new Float64Array(ranker.memory.buffer, pointer, count * 4);
    matches.forEach(({ identity, album, distance, flags }, index) => {
      rows.set([identity, Number(album), distance, flags], index * 4);
    });
    if(ordered){
      const size=ranker.ordered_lyrics(count);
      const result=new Float64Array(ranker.memory.buffer,pointer,count*4);
      return Array.from({length:size},(_,i)=>({...matches[result[i*4+2]],mode:result[i*4],score:result[i*4+1]}));
    }
    if (ranker.rank_lyrics_matches(count) === count) {
      return matches.map((item, index) => ({ ...item, mode: rows[index * 4], score: rows[index * 4 + 1] }));
    }
  }
  if(ordered)return scoreLyrics(matches,false).filter(item=>item.mode).sort((a,b)=>b.score-a.score);
  return matches.map(item => {
    const { identity, album, distance, flags } = item;
    const close = distance >= 0 && distance <= 7;
    let mode = 0;
    if ((flags & 1) && (close || (distance < 0 && identity === 3))) mode = 3;
    else if ((flags & 3) && (distance <= 45 || album)) mode = 2;
    else if ((flags & 4) && identity === 3 && (close || album)) mode = 1;
    return { ...item, mode, score: mode * 1000 + identity * 100 + Number(album) * 45 -
      (distance < 0 ? 20 : Math.min(distance, 60)) };
  });
}

function searchWordDistance(left, right) {
  if (left === right) return 0;
  const a = Array.from(left);
  const b = Array.from(right);
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  let earlier;
  for (let i = 0; i < a.length; i++) {
    const row = [i + 1];
    for (let j = 0; j < b.length; j++) {
      row[j + 1] = Math.min(previous[j + 1] + 1, row[j] + 1, previous[j] + Number(a[i] !== b[j]));
      if (i > 0 && j > 0 && a[i] === b[j - 1] && a[i - 1] === b[j]) {
        row[j + 1] = Math.min(row[j + 1], earlier[j - 1] + 1);
      }
    }
    earlier = previous;
    previous = row;
  }
  return previous[b.length];
}

export function fuzzyTitleScore(queryWords, titleWords) {
  const skipped = titleWords.length - queryWords.length;
  if (!queryWords.length || skipped < 0 || skipped > (titleWords.length >= 4 ? 2 : 1)) return 0;
  if (ranker) refreshMemoryViews();
  if (searchTitles && queryWords.length <= MAX_QUERY_WORDS &&
      [...queryWords, ...titleWords].every(word => word.length <= MAX_WORD)) {
    const query = queryWords.join("\0");
    const title = titleWords.join("\0");
    if (query.length <= MAX_TITLE && title.length <= MAX_TITLE) {
      const pack = (text, start) => {
        let offset = start;
        for (const letter of text) searchTitles[offset++] = letter.codePointAt(0);
        return offset - start;
      };
      return ranker.search_title_score(pack(query, 0), pack(title, MAX_TITLE));
    }
  }
  return fallbackTitleScore(queryWords, titleWords);
}

function fallbackTitleScore(queryWords, titleWords) {
  const skipped = titleWords.length - queryWords.length;
  if (!queryWords.length || skipped < 0 || skipped > (titleWords.length >= 4 ? 2 : 1)) return 0;
  if (queryWords.length === 1 && queryWords[0].length < 5) return 0;
  const costs = Array(queryWords.length + 1).fill(Infinity);
  costs[0] = 0;
  for (const titleWord of titleWords) {
    for (let index = queryWords.length - 1; index >= 0; index--) {
      if (costs[index] > 2) continue;
      const word = queryWords[index];
      const length = Math.min(word.length, titleWord.length);
      const allowance = length >= 7 ? 2 : length >= 3 ? 1 : 0;
      if (Math.abs(word.length - titleWord.length) > allowance) continue;
      const distance = searchWordDistance(word, titleWord);
      if (distance <= allowance) costs[index + 1] = Math.min(costs[index + 1], costs[index] + distance);
    }
  }
  const edits = costs[queryWords.length];
  return edits <= 2 ? 484 - skipped * 12 - edits * 12 : 0;
}

function recordingSourceFlags(track) {
  const topic = /\s[-–—]\sTopic$/i.test(track.artist || "");
  const verified = track.channelVerified === true || /VEVO$/i.test(track.artist || "");
  const officialAudio = (topic || verified) && /\bofficial (?:music )?(?:audio|visualizer)\b/i.test(track.originalTitle || track.title || "");
  return Number(topic) * 4 + Number(verified) * 8 + Number(officialAudio) * 16 +
    Number(track.musicVideoType === "MUSIC_VIDEO_TYPE_OMV") * 32;
}

export function rankRecordings(items, expectedDuration, album, albumKey, studioPriority, studioBonus, studioMode = false) {
  if (items.length < 2) return items;
  const size = items.length;
  const pointer = ranker?.prepare_candidates?.(size);
  if (pointer) {
    refreshMemoryViews();
    const rows = new Float64Array(ranker.memory.buffer, pointer, size * 4);
    for (let index = 0; index < size; index++) {
      const item = items[index];
      const offset = index * 4;
      rows[offset] = item.durationMs || 0;
      rows[offset + 1] = (album && item.album && albumKey(item.album) === album ? 1 : 0) +
        (item.musicVideoType === "MUSIC_VIDEO_TYPE_ATV" ? 2 : 0) +
        (studioMode ? recordingSourceFlags(item) : 0);
      rows[offset + 2] = studioPriority?.(item) || 0;
    }
    if (ranker.rank_candidates(size, expectedDuration || 0, studioBonus) === size) {
      return items.map((_, index) => items[rows[index * 4 + 3]]);
    }
  }

  return items.map((item, index) => {
    const difference = expectedDuration && item.durationMs ? Math.abs(item.durationMs - expectedDuration) : 15_000;
    const sameAlbum = album && item.album && albumKey(item.album) === album;
    const flags = studioMode ? recordingSourceFlags(item) : 0;
    const sourceBonus = (flags & 4 ? 8_000 : 0) + (flags & 8 ? 2_000 : 0) + (flags & 16 ? 5_000 : 0);
    const videoPenalty = flags & 32 ? 12_000 : 0;
    const score = difference + index * 30 - (sameAlbum ? 20_000 : 0) - sourceBonus + videoPenalty -
      (item.musicVideoType === "MUSIC_VIDEO_TYPE_ATV" ? studioBonus : 0);
    return { item, score, priority: studioPriority?.(item) || 0 };
  }).sort((a, b) => b.priority - a.priority || a.score - b.score).map(entry => entry.item);
}

export function rankSearchResults(items, queryWords) {
  if (items.length < 2 || !queryWords) return items.map(item => item.track);
  const pointer = ranker?.prepare_search_results(items.length);
  if (ranker) refreshMemoryViews();
  if (pointer) {
    const searchResults = new Float64Array(ranker.memory.buffer, pointer, items.length * 6);
    for (const [index, item] of items.entries()) {
      const offset = index * 6;
      // Keep these bits in the same order as the flags in the Rust scorer.
      searchResults[offset] = Number(item.exactPair) | Number(item.matchesTitle) << 1 |
        Number(item.matchesArtist) << 2 | Number(item.partial) << 3 |
        Number(item.alternate) << 4 | Number(item.catalogueAudio) << 5 | Number(item.familiar) << 6;
      searchResults[offset + 1] = item.fuzzyTitle;
      searchResults[offset + 2] = item.fuzzyPair;
      searchResults[offset + 3] = item.matched;
      searchResults[offset + 4] = Number(item.track.plays) || 0;
    }
    if (ranker.rank_search_results(items.length, queryWords) === items.length) {
      return items.map((_, index) => items[searchResults[index * 6 + 5]].track);
    }
  }

  return items.map(item => {
    const { track, exactPair, fuzzyPair, matchesTitle, fuzzyTitle, matchesArtist, matched, partial, catalogueAudio, alternate, familiar } = item;
    const score = exactPair ? 600 : fuzzyPair ? fuzzyPair + 100 : matchesTitle ? 500 : fuzzyTitle || (matchesArtist ? 420
      : matched === queryWords ? 340 : matched + Number(partial) === queryWords ? 290
      : 200 * matched / queryWords);
    const popularity = catalogueAudio && (matchesTitle || fuzzyTitle || fuzzyPair) && !exactPair
      ? Math.min(54, Math.max(0, (Math.log10(Math.max(1, Number(track.plays) || 0)) - 3) * 9))
      : 0;
    return { track, score: score + popularity + (catalogueAudio && matchesTitle ? 8 : 0) + (familiar ? 70 : 0) - (alternate ? 120 : 0) };
  }).sort((a, b) => b.score - a.score).map(item => item.track);
}

export function shuffleTrackOrder(tracks, random = Math.random) {
  const count = tracks.length;
  const pointer = count > 1 && ranker?.prepare_queue_order?.(count);
  if (pointer) {
    const order = new Uint32Array(ranker.memory.buffer, pointer, count * 2);
    for (let index = count - 1; index > 0; index--) {
      order[index * 2 + 1] = Math.floor(random() * (index + 1));
    }
    order[1] = 0;
    if (ranker.shuffle_queue_order(count) === count) {
      refreshMemoryViews();
      return tracks.map((_, index) => tracks[order[index * 2]]);
    }
  }
  const result = [...tracks];
  for (let index = count - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

export function moveTrackOrder(tracks, from, target, after) {
  if (from === target) return tracks;
  const to = target - Number(from < target) + Number(after);
  const indexAt = ranker?.moved_track_index;
  if (indexAt) {
    return tracks.map((_, index) => tracks[indexAt(index, from, to)]);
  }
  const result = [...tracks];
  const [track] = result.splice(from, 1);
  result.splice(to, 0, track);
  return result;
}

export function nextTrackIndex(count, current, removed, wrap) {
  const indexAt = ranker?.next_queue_index;
  if (indexAt) return indexAt(count, current, removed, wrap);
  const index = current < 0 ? removed : current + 1;
  return index < count ? index : wrap && count > 0 ? 0 : -1;
}

export function sortTracksByPopularity(tracks, mode) {
  const primary = mode === "catalogue" ? track => Number(track.popularity ?? 0)
    : mode === "artist" ? track => Number(track.plays || track.popularity || 0)
    : track => Number(track.plays) || 0;
  return sortByNumericRank(tracks, primary, mode === "plays" ? track => Number(track.popularity) || 0 : undefined);
}

export function sortByNumericRank(items, primary, secondary = () => 0) {
  const count = items.length;
  if (count < 2) return items;
  const pointer = ranker?.prepare_popularity_rows?.(count);
  if (pointer) {
    refreshMemoryViews();
    const rows = new Float64Array(ranker.memory.buffer, pointer, count * 3);
    let valid = true;
    for (const [index, item] of items.entries()) {
      const score = primary(item);
      const tieBreak = secondary(item);
      if (Number.isNaN(score) || Number.isNaN(tieBreak)) {
        valid = false;
        break;
      }
      rows[index * 3] = score;
      rows[index * 3 + 1] = tieBreak;
    }
    if (valid && ranker.sort_popularity_rows(count) === count) {
      return items.map((_, index) => items[rows[index * 3 + 2]]);
    }
  }
  return [...items].sort((a, b) => primary(b) - primary(a) || secondary(b) - secondary(a));
}

export function restoreCollectionOrder(tracks, queue) {
  const remaining = new Map(tracks.map(track => [track.id, track]));
  const count = remaining.size;
  if (!count || !queue.length) return [...remaining.values()];
  const pointer = ranker?.prepare_collection_order?.(queue.length + count * 2);
  if (pointer) {
    refreshMemoryViews();
    const rows = new Uint32Array(ranker.memory.buffer, pointer, queue.length + count * 2);
    const uniqueTracks = [...remaining.values()];
    const indexes = new Map(uniqueTracks.map((track, index) => [track.id, index]));
    for (let index = 0; index < queue.length; index++) {
      rows[index] = indexes.get(queue[index].id) ?? count;
    }
    if (ranker.restore_collection_order(count, queue.length) === count) {
      return uniqueTracks.map((_, index) => uniqueTracks[rows[queue.length + count + index]]);
    }
  }
  const ordered = [];
  for (const item of queue) {
    const track = remaining.get(item.id);
    if (!track) continue;
    ordered.push(track);
    remaining.delete(item.id);
  }
  return [...ordered, ...remaining.values()];
}

export function collectionDuration(tracks) {
  if (!tracks.length) return 0;
  const pointer = ranker?.prepare_collection_durations?.(tracks.length);
  if (pointer) {
    refreshMemoryViews();
    const rows = new Float64Array(ranker.memory.buffer, pointer, tracks.length);
    for (let index = 0; index < tracks.length; index++) {
      const value = tracks[index].durationMs;
      rows[index] = typeof value === "number" ? value : 0;
    }
    return ranker.total_collection_duration(tracks.length);
  }
  return tracks.reduce((total, track) =>
    total + (Number.isFinite(track.durationMs) && track.durationMs > 0 ? track.durationMs : 0), 0);
}

export function buildPlaybackQueue(tracks, start = 0, radio = null, skipSpotify = true) {
  const trackCount = tracks.length;
  const radioCount = radio?.length ?? 0;
  const count = trackCount + radioCount;
  start = start > 0 && start < trackCount ? start : 0;
  const prepare = ranker?.build_playback_queue && ranker.prepare_queue_order;
  const pointer = count && prepare?.(count);
  if (pointer) {
    refreshMemoryViews();
    const rows = new Uint32Array(ranker.memory.buffer, pointer, count * 2);
    for (let index = 0; index < trackCount; index++) {
      rows[index * 2 + 1] = Number(skipSpotify && tracks[index].platform === "spotify");
    }
    for (let index = 0; index < radioCount; index++) {
      rows[(trackCount + index) * 2 + 1] = Number(skipSpotify && radio[index].platform === "spotify");
    }
    const size = ranker.build_playback_queue(trackCount, radioCount, start);
    if (!start && !radio && size === count) return tracks;
    return Array.from({ length: size }, (_, index) => {
      const source = rows[index * 2];
      return source < trackCount ? tracks[source] : radio[source - trackCount];
    });
  }
  const ordered = start ? [...tracks.slice(start), ...tracks.slice(0, start)] : tracks;
  const combined = radio ? [...ordered, ...radio] : ordered;
  return skipSpotify && combined.some(track => track.platform === "spotify")
    ? combined.filter(track => track.platform !== "spotify") : combined;
}

export function pickShuffledQueueTrack(tracks, currentId, tried, cached, random = Math.random) {
  const count = tracks.length;
  if (!count) return null;
  const eligible = track => track.id !== currentId && !tried?.has(track.id);
  const pointer = ranker?.collect_shuffle_candidates && ranker.prepare_queue_order(count);
  if (pointer) {
    refreshMemoryViews();
    const rows = new Uint32Array(ranker.memory.buffer, pointer, count * 2);
    for (let index = 0; index < count; index++) rows[index * 2 + 1] = Number(eligible(tracks[index]));
    const size = ranker.collect_shuffle_candidates(count);
    return size ? cached ?? tracks[rows[Math.floor(random() * size) * 2]] : null;
  }
  const candidates = tracks.filter(eligible);
  return candidates.length ? cached ?? candidates[Math.floor(random() * candidates.length)] : null;
}

export function queueRemovalCursor(index, removingCurrent, previous) {
  const adjust = ranker?.queue_removal_cursor;
  if (adjust) return adjust(index, removingCurrent, previous);
  if (index < 0) return -1;
  if (removingCurrent) return index;
  return index < previous ? previous - 1 : -1;
}

export function previousTrackIndex(count, current, removed, wrap) {
  const indexAt = ranker?.previous_queue_index;
  if (indexAt) return indexAt(count, current, removed, wrap);
  if (!count) return -1;
  const index = (current < 0 ? removed : current) - 1;
  return index >= 0 && index < count ? index : wrap ? count - 1 : 0;
}

export function queueMode(playlistId, repeat, likedRepeatMode) {
  const kind = !playlistId ? 0 : playlistId === "library:liked" ? 1 : playlistId.startsWith("artist-queue:") ? 2 : 3;
  const likedRepeat = likedRepeatMode === "all";
  return ranker?.queue_mode?.(kind, Boolean(repeat), likedRepeat) ??
    (kind === 0 ? 2 : kind === 1 ? Number(likedRepeat) * 2 : kind === 2 ? 0 : repeat ? 2 : 1);
}

function queueLocationRows(tracks, first, second = () => false) {
  const address = tracks.length && ranker?.prepare_queue_locations?.(tracks.length);
  if (address) {
    const rows = new Uint32Array(ranker.memory.buffer, address, tracks.length);
    for (const [index, track] of tracks.entries())
      rows[index] = Number(Boolean(first(track))) | (Number(Boolean(second(track))) << 1);
  }
  return address;
}

export function locateQueuePair(tracks, firstId, secondId) {
  const first = track => track.id === firstId;
  const second = track => track.id === secondId;
  const address = queueLocationRows(tracks, first, second);
  if (!address) return [tracks.findIndex(first), tracks.findIndex(second)];
  const locations = ranker.locate_queue_pair(tracks.length);
  return new Int32Array(ranker.memory.buffer, locations, 2);
}

export function locateQueueStep(tracks, currentId, removed, wrap, backwards = false) {
  const first = track => track.id === currentId;
  const address = queueLocationRows(tracks, first);
  if (address) return ranker.locate_queue_step(tracks.length, removed, wrap, backwards);
  const index = tracks.findIndex(first);
  return backwards ? previousTrackIndex(tracks.length, index, removed, wrap)
    : nextTrackIndex(tracks.length, index, Math.max(0, removed), wrap);
}

export function locateQueueRemoval(tracks, removedId, removingCurrent, previous, remainingIds) {
  const first = track => track.id === removedId;
  const second = track => remainingIds?.has(track.id);
  const address = queueLocationRows(tracks, first, second);
  if (!address) return [queueRemovalCursor(tracks.findIndex(first), removingCurrent, previous), tracks.findIndex(second)];
  const locations = ranker.locate_queue_removal(tracks.length, removingCurrent, previous);
  return new Int32Array(ranker.memory.buffer, locations, 2);
}

function libraryRows(count) {
  const pointer = count && ranker?.prepare_library_items?.(count);
  if (!pointer) return null;
  refreshMemoryViews();
  return new Uint32Array(ranker.memory.buffer, pointer, count * 2);
}

function matchLibraryRows(items, matches, extra = 0) {
  const rows = libraryRows(items.length + extra);
  if (!rows) return null;
  for (let index = 0; index < items.length; index++) rows[index * 2 + 1] = Number(Boolean(matches(items[index])));
  return rows;
}

function readLibraryItems(items, rows, count, newItem) {
  return Array.from({ length: count }, (_, index) => {
    const item = rows[index * 2];
    return item === items.length ? newItem : items[item];
  });
}

export function removeLibraryTrack(tracks, trackId) {
  const matches = track => track.id === trackId;
  const rows = matchLibraryRows(tracks, matches);
  if (rows) return readLibraryItems(tracks, rows, ranker.retain_library_items(tracks.length));
  return tracks.filter(track => !matches(track));
}

export function updatePlayHistory(history, track, limit) {
  const matches = item => item.id === track.id;
  const rows = matchLibraryRows(history, matches, 1);
  if (rows) return readLibraryItems(history, rows, ranker.prepend_play_history(history.length, limit), track);
  return [track, ...history.filter(item => !matches(item))].slice(0, limit);
}

export function updateSearchHistory(history, query) {
  const key = query.normalize("NFKC").toLowerCase();
  const matches = item => item.normalize("NFKC").toLowerCase() === key;
  const rows = matchLibraryRows(history, matches, 1);
  if (rows) return readLibraryItems(history, rows, ranker.prepend_play_history(history.length, 5), query);
  return [query, ...history.filter(item => !matches(item))].slice(0, 5);
}

export function compatibleVideoDuration(videoMs, studioMs) {
  if (ranker?.compatible_video_duration) return Boolean(ranker.compatible_video_duration(videoMs, studioMs));
  return videoMs > 0 && studioMs >= videoMs * 0.65 && studioMs <= videoMs * 1.6;
}

export function playbackHedgeDelay(stage) {
  return ranker?.playback_hedge_delay?.(stage) ?? ([40, 170, 40, 65, 100][stage] ?? 0);
}

export function selectPlaybackCandidates(items, seen, live, includeVideo, retryLive) {
  const count = items.length;
  const pointer = count && ranker?.prepare_playback_candidates?.(count);
  const isArtTrack = item => item.musicVideoType === "MUSIC_VIDEO_TYPE_ATV";
  const isVideo = item => item.musicVideoType === "MUSIC_VIDEO_TYPE_OMV";
  if (pointer) {
    const rows = new Uint32Array(ranker.memory.buffer, pointer, count);
    for (const [index, item] of items.entries()) {
      rows[index] = Number(Boolean(item.youtubeId)) | (Number(isArtTrack(item)) << 1) |
        (Number(isVideo(item)) << 2) | (Number(seen.has(item.youtubeId)) << 3) |
        (Number(Boolean(seen.get(item.youtubeId))) << 4);
    }
    const selected = ranker.select_playback_candidates(count, Number(live), Number(includeVideo), Number(retryLive));
    return Array.from({ length: selected }, (_, index) => items[rows[index]]);
  }
  return items.filter(item => item.youtubeId && (live || includeVideo || !isVideo(item)) &&
    (!seen.has(item.youtubeId) || (isArtTrack(item) && !seen.get(item.youtubeId) && (!live || retryLive))));
}

export function toggleLibraryFavorite(tracks, track, matchesRecording) {
  const matches = item => matchesRecording(item, track);
  const rows = matchLibraryRows(tracks, matches, 1);
  if (rows) return readLibraryItems(tracks, rows, ranker.toggle_library_favorite(tracks.length), track);
  const remaining = tracks.filter(item => !matches(item));
  return remaining.length === tracks.length ? [track, ...tracks] : remaining;
}

function selectLibraryPage(existing, incoming, keyOf, limit) {
  const total = existing.length + incoming.length;
  const rows = libraryRows(total * 2);
  if (rows) {
    const ids = new Map();
    for (let index = 0; index < total; index++) {
      const key = keyOf(index < existing.length ? existing[index] : incoming[index - existing.length]);
      if (!ids.has(key)) ids.set(key, ids.size);
      rows[index * 2 + 1] = ids.get(key);
    }
    const count = limit === undefined ? ranker.select_new_page_items(existing.length, incoming.length, ids.size)
      : ranker.select_distinct_library_items(existing.length, incoming.length, ids.size, limit);
    return readLibraryItems(incoming, rows, count);
  }
  const ids = new Set(existing.map(keyOf));
  if (limit === undefined) return incoming.filter(item => !ids.has(keyOf(item)));
  const selected = [];
  for (const item of incoming) {
    if (selected.length === limit) break;
    const key = keyOf(item);
    if (ids.has(key)) continue;
    ids.add(key);
    selected.push(item);
  }
  return selected;
}

export function appendLibraryPage(existing, incoming) {
  return [...existing, ...selectLibraryPage(existing, incoming, track => track.id)];
}

export function selectDistinctLibraryItems(existing, incoming, keyOf, limit = incoming.length) {
  return selectLibraryPage(existing, incoming, keyOf, Math.min(limit, incoming.length));
}

export function matchesLibraryPhrase(query, title, artist, album) {
  if (!title || (query.length !== title.length && query.length !== title.length + artist.length &&
      query.length !== title.length + album.length)) return false;
  if (ranker?.matches_library_phrase) {
    const encoder = new TextEncoder();
    const fields = [query, title, artist, album].map(value => encoder.encode(value));
    const length = fields.reduce((sum, value) => sum + value.length, 0);
    const pointer = ranker.prepare_library_search_text(length);
    if (pointer) {
      refreshMemoryViews();
      const packed = new Uint8Array(ranker.memory.buffer, pointer, length);
      let offset = 0;
      for (const field of fields) {
        packed.set(field, offset);
        offset += field.length;
      }
      return Boolean(ranker.matches_library_phrase(...fields.map(value => value.length)));
    }
  }
  return [title, artist + title, title + artist, album + title, title + album].includes(query);
}

export function countCatalogTerms(query, trackWords) {
  const count = query.length + trackWords.length;
  const pointer = count && ranker?.prepare_catalog_terms?.(count);
  if (!pointer) return query.filter(word => trackWords.includes(word)).length;
  const rows = new Uint32Array(ranker.memory.buffer, pointer, count);
  const ids = new Map();
  let index = 0;
  for (const terms of [query, trackWords]) {
    for (const word of terms) {
      if (!ids.has(word)) ids.set(word, ids.size);
      rows[index++] = ids.get(word);
    }
  }
  return ranker.count_catalog_terms(query.length, trackWords.length);
}

export function searchCatalogFeatures(query, title, artist, canonical, album) {
  const fields = [query, title, artist, canonical, album];
  const supportsFuzzy = query.length <= MAX_QUERY_WORDS && [query, title].every(words =>
    words.every(word => word.length <= MAX_WORD) && words.join("\0").length <= MAX_TITLE);
  if (ranker?.analyze_search_features && supportsFuzzy) {
    const encoded = fields.map(words => words.join("\0"));
    const length = encoded.reduce((size, value) => size + value.length, 0);
    const address = length && ranker.prepare_search_features(length);
    if (address) {
      const input = new Uint32Array(ranker.memory.buffer, address, length);
      let offset = 0;
      const sizes = encoded.map(value => {
        const start = offset;
        for (const letter of value) input[offset++] = letter.codePointAt(0);
        return offset - start;
      });
      const result = ranker.analyze_search_features(...sizes);
      if (result) {
        const [flags, fuzzyTitle, fuzzyPair, matched] = new Uint32Array(ranker.memory.buffer, result, 4);
        return { exactPair: Boolean(flags & 1), matchesTitle: Boolean(flags & 2), matchesArtist: Boolean(flags & 4),
          partial: Boolean(flags & 8), fuzzyTitle, fuzzyPair, matched };
      }
    }
  }
  const phrase = query.join("");
  const loose = words => words.filter(word => word !== "the").join("");
  const loosePhrase = loose(query);
  const titleKey = title.join("");
  const looseTitle = loose(title);
  const artistKey = artist.join("");
  const albumKey = album.join("");
  const matchesTitle = titleKey === phrase || (looseTitle.length >= 5 && looseTitle === loosePhrase);
  const exactPair = [artistKey, canonical.join(""), albumKey, artistKey && albumKey ? artistKey + albumKey : ""].some(name =>
    name && titleKey && (phrase === name + titleKey || phrase === titleKey + name ||
      looseTitle.length >= 5 && (loosePhrase === name + looseTitle || loosePhrase === looseTitle + name)));
  const fuzzyPair = [artist, canonical, album].reduce((best, words) => {
    if (!words.length || words.length >= query.length) return best;
    if (words.every((word, index) => word === query[index])) best = Math.max(best, fuzzyTitleScore(query.slice(words.length), title));
    if (words.every((word, index) => word === query[query.length - words.length + index]))
      best = Math.max(best, fuzzyTitleScore(query.slice(0, -words.length), title));
    return best;
  }, 0);
  const trackWords = [...title, ...artist, ...album];
  const matched = countCatalogTerms(query, trackWords);
  const prefix = query.at(-1) || "";
  return { exactPair, matchesTitle, matchesArtist: artistKey === phrase, fuzzyTitle: matchesTitle ? 0 : fuzzyTitleScore(query, title),
    fuzzyPair, matched, partial: prefix.length >= 3 && trackWords.some(word => word.startsWith(prefix)) };
}

export function selectCatalogSources(group, albumOf, youtubePriority, keepOrder) {
  const youtubeOf = track => track.platform === "youtube" ? track : track.youtubeRecording;
  const pointer = group.length && ranker?.prepare_catalog_sources?.(group.length);
  if (pointer) {
    const rows = new Float64Array(ranker.memory.buffer, pointer, group.length * 6);
    const albums = new Map([["", 0]]);
    const albumKey = track => {
      const name = albumOf(track).toLowerCase();
      if (!albums.has(name)) albums.set(name, albums.size);
      return albums.get(name);
    };
    for (const [index, track] of group.entries()) {
      const youtube = youtubeOf(track);
      const deezer = track.platform === "deezer";
      const flags = Number(track.platform === "spotify") | (Number(Boolean(youtube)) << 1) |
        (Number(deezer) << 2) | (Number(track.id === "dz:3065579911") << 3);
      rows.set([flags, youtube ? youtubePriority(youtube) : 0, youtube ? albumKey(youtube) : 0,
        deezer ? albumKey(track) : 0, Number(track.plays) || 0, 0], index * 6);
    }
    if (ranker.pick_catalog_sources(group.length, Number(keepOrder))) {
      const [spotifyIndex, youtubeIndex, deezerIndex, primaryIndex, plays] = rows;
      const sp = group[spotifyIndex];
      const yt = youtubeIndex < 0 ? undefined : youtubeOf(group[youtubeIndex]);
      const dz = group[deezerIndex];
      const primary = keepOrder || sp || dz || !yt ? group[primaryIndex] : yt;
      return { sp, yt, dz, primary, plays };
    }
  }
  const sp = group.find(track => track.platform === "spotify");
  const youtube = group.map(youtubeOf).filter(Boolean);
  const yt = youtube.sort((a, b) => youtubePriority(b) - youtubePriority(a))[0];
  const album = albumOf(yt).toLowerCase();
  const deezer = group.filter(track => track.platform === "deezer");
  const dz = deezer.find(track => track.id === "dz:3065579911") ||
    deezer.find(track => album && albumOf(track).toLowerCase() === album) || deezer[0];
  const primary = keepOrder ? group[0] : sp ?? dz ?? yt ?? group[0];
  const plays = Math.max(0, ...group.map(track => Number(track.plays) || 0));
  return { sp, yt, dz, primary, plays };
}

export function mergeArtistProfiles(profiles, keyOf, inferred) {
  const count = profiles.length;
  const total = profiles.reduce((sum, profile) => sum + profile.trackIds.length, 0);
  const rowPointer = count && ranker?.prepare_artist_rows?.(count);
  const trackPointer = rowPointer && ranker.prepare_artist_tracks(total);
  if (rowPointer && trackPointer) {
    const rows = new Float64Array(ranker.memory.buffer, rowPointer, count * 6);
    const encodedTracks = new Uint32Array(ranker.memory.buffer, trackPointer, total);
    const keys = new Map();
    const idCodes = new Map();
    const ids = [];
    let offset = 0;
    for (const [index, profile] of profiles.entries()) {
      const key = keyOf(profile.name);
      if (!keys.has(key)) keys.set(key, keys.size);
      rows.set([keys.get(key), offset, profile.trackIds.length, Number(profile.popularity), Number(Boolean(profile.artwork)), 0], index * 6);
      for (const id of profile.trackIds) {
        if (!idCodes.has(id)) { idCodes.set(id, ids.length); ids.push(id); }
        encodedTracks[offset++] = idCodes.get(id);
      }
    }
    const length = ranker.merge_artist_rows(count, total, Number(inferred));
    const resultRows = new Float64Array(ranker.memory.buffer, rowPointer, length * 6);
    const resultTracks = new Uint32Array(ranker.memory.buffer, trackPointer, total);
    return Array.from({ length }, (_, index) => {
      const [first, artwork, start, size, popularity] = resultRows.subarray(index * 6, index * 6 + 5);
      return { ...profiles[first], artwork: profiles[artwork].artwork,
        popularity: inferred ? popularity : profiles[first].popularity,
        trackIds: Array.from(resultTracks.subarray(start, start + size), id => ids[id]) };
    });
  }
  const groups = new Map();
  for (const profile of profiles) {
    const key = keyOf(profile.name);
    const existing = groups.get(key);
    if (!existing) groups.set(key, { ...profile, trackIds: new Set(profile.trackIds) });
    else {
      for (const id of profile.trackIds) existing.trackIds.add(id);
      if (inferred) existing.popularity = Math.max(existing.popularity, profile.popularity);
      else if (!existing.artwork) existing.artwork = profile.artwork;
    }
  }
  return Array.from(groups.values(), profile => ({ ...profile, trackIds: [...profile.trackIds] }));
}

export function groupReleaseTracks(tracks, albumOf) {
  const pointer = tracks.length && ranker?.prepare_release_rows?.(tracks.length);
  if (pointer) {
    const names = new Map();
    const albums = tracks.map(albumOf);
    const rows = new Uint32Array(ranker.memory.buffer, pointer, tracks.length * 4);
    for (const [index, name] of albums.entries()) {
      if (name && !names.has(name)) names.set(name, names.size);
      rows[index * 4] = name ? names.get(name) : 0xffffffff;
    }
    const count = ranker.group_release_tracks(tracks.length, names.size);
    const result = new Uint32Array(ranker.memory.buffer, pointer, tracks.length * 4);
    let offset = 0;
    return Array.from({ length: count }, (_, group) => {
      const first = result[group * 4 + 2];
      const length = result[group * 4 + 3];
      return [albums[first], Array.from({ length }, () => tracks[result[offset++ * 4 + 1]])];
    });
  }
  const groups = new Map();
  for (const track of tracks) {
    const name = albumOf(track);
    if (!name) continue;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(track);
  }
  return [...groups];
}

export function describeRelease(name, tracks) {

  const namedSingle = /(?:\(single\)|\[single\]|[-–—]\s*single)\s*$/i.test(name);
  const pointer = tracks.length && ranker?.prepare_release_rows?.(tracks.length);
  if (pointer) {
    const rows = new Uint32Array(ranker.memory.buffer, pointer, tracks.length * 4);
    tracks.forEach((track, index) => { rows[index * 4] = Number(Boolean(track.artwork)); });
    const description = ranker.describe_release(tracks.length, Number(namedSingle));
    if (description >= 0) {
      return { name, tracks, cover: tracks[(description >>> 1) - 1]?.artwork || "", single: Boolean(description & 1) };
    }
  }
  return { name, tracks, cover: tracks.find(track => track.artwork)?.artwork || "",
    single: tracks.length === 1 || namedSingle };
}

export function partitionReleases(releases, selectedAlbum, normalize) {
  const selectedKey = normalize(selectedAlbum);
  const pointer = releases.length && ranker?.prepare_release_rows?.(releases.length);
  if (pointer) {
    const rows = new Uint32Array(ranker.memory.buffer, pointer, releases.length * 4);
    releases.forEach((release, index) => {
      rows[index * 4] = Number(normalize(release.name) === selectedKey);
      rows[index * 4 + 1] = Number(release.single);
    });
    const selected = ranker.partition_releases(releases.length, 1);
    const fullAlbums = [];
    const singles = [];
    for (let index = 0; index < releases.length; index++) {
      const album = rows[index * 4 + 2];
      const single = rows[index * 4 + 3];
      if (album) fullAlbums.push(releases[album - 1]);
      if (single) singles.push(releases[single - 1]);
    }
    return { selectedRelease: releases[selected], fullAlbums, singles };
  }
  return { selectedRelease: releases.find(release => normalize(release.name) === selectedKey),
    fullAlbums: releases.filter(release => !release.single), singles: releases.filter(release => release.single) };
}

function withCatalogRecordingMatcher(compare, operation) {
  const previous = compareCatalogRecording;
  compareCatalogRecording = compare;
  try { return operation(); }
  finally { compareCatalogRecording = previous; }
}

export function groupCatalogRecordings(tracks, keyOf, equivalent, catalogRow) {
  const pointer = tracks.length && ranker?.prepare_recording_groups?.(tracks.length);
  if (pointer) {
    const buckets = new Map();
    const rows = new Uint32Array(ranker.memory.buffer, pointer, tracks.length * 3);
    for (const [index, track] of tracks.entries()) {
      const key = catalogRow ? "" : keyOf(track);
      if (!buckets.has(key)) buckets.set(key, buckets.size);
      rows[index * 3] = buckets.get(key);
    }
    const count = withCatalogRecordingMatcher((first, second) => equivalent(tracks[first], tracks[second]),
      () => ranker.group_recordings(tracks.length, buckets.size, catalogRow));
    const output = new Uint32Array(ranker.memory.buffer, pointer, tracks.length * 3);
    let offset = 0;
    return Array.from({ length: count }, (_, group) =>
      Array.from({ length: output[group * 3 + 1] }, () => tracks[output[offset++ * 3 + 2]]));
  }
  const groups = [];
  const buckets = new Map();
  for (const track of tracks) {
    const key = catalogRow ? "" : keyOf(track);
    const existing = buckets.get(key) || [];
    const matched = catalogRow ? groups.find(group => equivalent(group[0], track))
      : existing.find(group => group.every(item => equivalent(item, track)));
    if (matched) matched.push(track);
    else {
      const group = [track];
      groups.push(group);
      existing.push(group);
      buckets.set(key, existing);
    }
  }
  return groups;
}

export function locateCatalogRecording(tracks, current, equivalent) {
  const pointer = tracks.length && ranker?.prepare_recording_groups?.(tracks.length);
  if (!pointer) return tracks.find(track => track.id === current.id) || tracks.find(track => equivalent(track, current));
  const rows = new Uint32Array(ranker.memory.buffer, pointer, tracks.length * 3);
  tracks.forEach((track, index) => { rows[index * 3] = Number(track.id === current.id); });
  const index = withCatalogRecordingMatcher(first => equivalent(tracks[first], current),
    () => ranker.locate_recording(tracks.length));
  return tracks[index];
}

export function selectRelatedCatalogRecordings(reference, incoming, equivalent) {
  const pointer = incoming.length && ranker?.prepare_recording_groups?.(incoming.length);
  if (!pointer) return incoming.filter(track => reference.some(item => equivalent(item, track)));
  const count = withCatalogRecordingMatcher((first, second) => equivalent(reference[first], incoming[second - reference.length]),
    () => ranker.select_related_recordings(reference.length, incoming.length));
  const rows = new Uint32Array(ranker.memory.buffer, pointer, count * 3);
  return Array.from({ length: count }, (_, index) => incoming[rows[index * 3]]);
}

export function pickRecommendationItems(items, keyOf, limit, options = {}) {
  const { excluded, allowed, shuffle = "off", random = Math.random } = options;
  const mode = shuffle === "before" ? 2 : shuffle === "after" ? 1 : 0;
  const address = items.length && ranker?.prepare_recommendations?.(items.length);
  if (address) {
    const keys = new Map();
    const rows = new Float64Array(ranker.memory.buffer, address, items.length * 4);
    let eligible = 0;
    let unique = 0;
    const available = mode === 1 ? new Set() : null;
    for (const [index, item] of items.entries()) {
      const key = keyOf(item, index);
      if (!keys.has(key)) keys.set(key, keys.size);
      const permitted = !allowed || allowed(item);
      const blocked = Boolean(excluded?.has(key));
      rows.set([keys.get(key), Number(!permitted) | (Number(blocked) << 1), 0, 0], index * 4);
      if (permitted) {
        eligible++;
        if (available && !blocked && !available.has(key)) { available.add(key); unique++; }
      }
    }
    const draws = mode === 2 ? eligible : mode === 1 ? unique : 0;
    for (let index = 0; index + 1 < draws; index++) rows[index * 4 + 2] = random();
    const count = ranker.choose_recommendations(items.length, limit, mode);
    const result = new Float64Array(ranker.memory.buffer, address, count * 4);
    return Array.from({ length: count }, (_, index) => items[result[index * 4 + 3]]);
  }
  const prepared = items.map((item, index) => ({ item, key: keyOf(item, index) }))
    .filter(({ item }) => !allowed || allowed(item));
  const ordered = mode === 2 ? shuffleTrackOrder(prepared, random) : prepared;
  const seen = new Set(excluded);
  const unique = ordered.filter(({ key }) => {
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const chosen = mode === 1 ? shuffleTrackOrder(unique, random) : unique;
  return chosen.slice(0, limit).map(({ item }) => item);
}

const profileTextRules = [
  /^#[\da-f]{6}$/i,
  /^[\w-]{11}$/,
  /^https?:\/\//i,
  /^(?:https?:\/\/|data:image\/(?:png|jpeg|webp|gif);base64,)/i,
  /^(?:youtube|deezer|spotify)$/
];

export function validateProfileText(value, kind) {
  if (typeof value !== "string") return false;
  if (ranker?.validate_profile_text) {
    const checked = kind === 2 || kind === 3 ? value.slice(0, 64) : value;
    if ((kind === 0 && checked.length !== 7) || (kind === 1 && checked.length !== 11) ||
        (kind === 4 && (checked.length < 6 || checked.length > 7)) || !checked.length) return false;
    const bytes = new TextEncoder().encode(checked);
    const address = ranker.prepare_profile_text(bytes.length);
    if (address) {
      new Uint8Array(ranker.memory.buffer, address, bytes.length).set(bytes);
      return Boolean(ranker.validate_profile_text(bytes.length, kind));
    }
  }
  return profileTextRules[kind].test(value);
}

export function planProfileImport(incoming, existing, prefix, sameContent) {
  const canonical = incoming.id.startsWith(prefix + "-");
  const imported = prefix + "-imported-";
  const address = existing.length && ranker?.prepare_profile_import?.(existing.length);
  if (address) {
    const rows = new Uint32Array(existing.length * 3);
    for (const [index, item] of existing.entries()) {
      const sameId = item.id === incoming.id;
      const importedId = !sameId && item.id.startsWith(imported);
      rows.set([Number(sameId), Number(importedId), Number((sameId || importedId) && sameContent(item))], index * 3);
    }
    new Uint32Array(ranker.memory.buffer, address, rows.length).set(rows);
    return ranker.plan_profile_import(existing.length, canonical);
  }
  const match = existing.findIndex(item => (item.id === incoming.id || item.id.startsWith(imported)) && sameContent(item));
  if (match >= 0) return match;
  return canonical && !existing.some(item => item.id === incoming.id) ? -1 : -2;
}

function libraryEdit(items, matches, operation, update) {
  const address = ranker?.prepare_library_edit?.(items.length + 1);
  if (address) {
    const rows = new Uint32Array(ranker.memory.buffer, address, (items.length + 1) * 2);
    items.forEach((item, index) => { rows[index * 2 + 1] = Number(Boolean(matches(item))); });
    const count = ranker.edit_library_collection(items.length, operation);
    const values = Array.from({ length: count }, (_, index) => rows[index * 2]);
    return values.map(value => value & 1 ? update(items[value >>> 1]) : items[value >>> 1]);
  }
  if (operation === 0) return items.map(item => matches(item) ? update(item) : item);
  if (operation === 1) return items.filter(item => !matches(item));
  const remaining = items.filter(item => !matches(item));
  return remaining.length === items.length ? [...remaining, update()] : remaining;
}

export function updateLibraryItem(items, id, update) {
  return libraryEdit(items, item => item.id === id, 0, update);
}

export function deleteLibraryItem(items, id) {
  return libraryEdit(items, item => item.id === id, 1);
}

export function toggleLibrarySubscription(items, candidate, matches) {
  return libraryEdit(items, item => matches(item, candidate), 2, () => candidate);
}

export function playlistEditTargets(operation, target, selected, playing) {
  const selectedMatch = selected === target;
  const playingMatch = playing === target;
  const action = ranker?.playlist_edit_targets?.(operation, selectedMatch, playingMatch) ??
    (Number(selectedMatch) | (Number(playingMatch && operation < 3) << 1) |
      (Number(playingMatch && operation === 2) << 2));
  return { refreshView: Boolean(action & 1), refreshQueue: Boolean(action & 2), cancelShuffle: Boolean(action & 4) };
}

const earlyPlaybackEpochs = [0, 0];
export function playbackEpoch(queue = false, advance = false) {
  const index = Number(queue);
  if (ranker?.playback_epoch) return earlyPlaybackEpochs[index] + (ranker.playback_epoch(queue, advance) >>> 0);
  if (advance) earlyPlaybackEpochs[index]++;
  return earlyPlaybackEpochs[index];
}

export function playbackStartRoute(current, cached, live, retry) {
  return ranker?.playback_start_route?.(current, cached, live, retry) ??
    (retry || live ? 0 : current ? 1 : cached ? 2 : 0);
}

export function playbackRecoveryRoute(active, resolving, sameSource, retry) {
  return ranker?.playback_recovery_route?.(active, resolving, sameSource, retry) ??
    (!active || resolving || !sameSource ? 0 : retry ? 1 : 2);
}

export function playbackQueueAction(candidate, repeated, radio, prepared) {
  return ranker?.playback_queue_action?.(candidate, repeated, radio, prepared) ??
    (candidate ? Number(!repeated) : radio && !prepared ? 2 : 0);
}

export function rankPersonalMix(items, artistOf, scoreOf, limit) {
  const address = items.length && ranker?.prepare_recommendations?.(items.length);
  if (address) {
    const artists = new Map();
    const rows = new Float64Array(ranker.memory.buffer, address, items.length * 4);
    items.forEach((item, index) => {
      const artist = artistOf(item);
      if (!artists.has(artist)) artists.set(artist, artists.size);
      rows.set([artists.get(artist), scoreOf(item), 0, 0], index * 4);
    });
    const count = ranker.rank_personal_mix(items.length, limit);
    const result = new Float64Array(ranker.memory.buffer, address, count * 4);
    return Array.from({ length: count }, (_, index) => items[result[index * 4 + 3]]);
  }
  const counts = new Map();
  return items.map(item => ({ item, score: scoreOf(item) })).sort((a,b) => b.score - a.score).map(row => row.item)
    .filter(item => {
      const key = artistOf(item);
      const count = counts.get(key) || 0;
      counts.set(key, count + 1);
      return count < 3;
    }).slice(0, limit);
}

export function createMixPlanner(rows) {
  const run = (limit, mode, focus, selectTaste) => {
    const ptr = rows.length && ranker?.prepare_mix_rows?.(rows.length);
    if (ptr) {
      const data = new Uint32Array(ranker.memory.buffer, ptr, rows.length * 8);
      rows.forEach((row, index) => data.set(row, index * 8));
      const count = selectTaste ? ranker.select_mix_tastes(rows.length, limit, focus) :
        ranker.build_personal_playlist(rows.length, limit, mode, focus);
      const result = new Uint32Array(ranker.memory.buffer, ptr, count * 8);
      return Array.from({ length: count }, (_, index) => result[index * 8 + 7]);
    }
    const artistWeights = new Map(), genreWeights = new Map();
    for (const [artist, genre, , flags, position] of rows) {
      if (flags & 8) continue;
      const weight = ((flags & 32) ? 3 : 0) + ((flags & 1) ? 5 : 0) + ((flags & 2) ? position < 8 ? 8 : 3 : 0) + ((flags & 4) ? 3 : 0);
      if (!weight) continue;
      artistWeights.set(artist, (artistWeights.get(artist) || 0) + weight);
      if (genre) genreWeights.set(genre, (genreWeights.get(genre) || 0) + weight);
    }
    if (selectTaste) return [...(focus ? genreWeights : artistWeights)].sort((a,b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, limit).map(([id]) => id);
    const score = ([artist, genre, , flags, , popularity, related]) => {
      const artistWeight = artistWeights.get(artist) || artistWeights.get(related) || 0;
      const genreWeight = genreWeights.get(genre) || 0;
      if (!(flags & 8) || mode === 0 && !(artistWeight || genreWeight) || mode === 1 && genre !== focus ||
          mode === 2 && artist !== focus && related !== focus || mode === 3 && (!(flags & 1) || flags & 2)) return -Infinity;
      return Math.min(artistWeight, 35) * 4 + Math.min(genreWeight, 50) * 3 + Math.min(popularity, 100) -
        ((flags & 16) ? 180 : 0) + (mode === 2 && artist === focus ? 60 : 0);
    };
    const available = rows.map((row, index) => ({ row, index, score: score(row) })).filter(item => Number.isFinite(item.score));
    const chosen = [], recordings = new Set(), artists = new Map();
    let previous;
    while (chosen.length < limit) {
      const adjusted = item => item.score - (item.row[0] === previous ? 35 : 0) - 14 * (artists.get(item.row[0]) || 0);
      const next = available.filter(({ row }) => !recordings.has(row[2]) && (mode >= 2 || (artists.get(row[0]) || 0) < 5))
        .sort((a,b) => adjusted(b) - adjusted(a) || a.index - b.index)[0];
      if (!next) break;
      previous = next.row[0];
      recordings.add(next.row[2]);
      artists.set(previous, (artists.get(previous) || 0) + 1);
      chosen.push(next.index);
    }
    return chosen;
  };
  return {
    tastes: (limit, genres = false) => run(limit, 0, Number(genres), true),
    playlist: (limit, mode, focus = 0) => run(limit, mode, focus, false)
  };
}

export function beginQueueTraversal(track, session) {
  const wasm = ranker;
  const tracks = [null];
  const ids = new Map();
  const idOf = item => {
    if (!item) return 0;
    if (!ids.has(item.id)) {
      ids.set(item.id, tracks.length);
      tracks.push(item);
    }
    return ids.get(item.id);
  };
  const original = idOf(track);
  const token = wasm?.begin_queue_traversal?.(original, session);
  const tested = new Set();
  let cursor = original, expected = 0, previousLive, filled = false, size = 0;
  return {
    get cursor() { return tracks[token === undefined ? cursor : wasm.queue_traversal_cursor(token)]; },
    get size() { return size; },
    has: id => token === undefined ? tested.has(ids.get(id)) : Boolean(wasm.queue_traversal_has(token, ids.get(id) || 0)),
    plan(next, radio, playback, allowLive) {
      const candidate = idOf(next);
      if (token !== undefined) {
        const action = wasm.plan_queue_traversal(token, candidate, radio, playback, allowLive);
        if (action === 1) size++;
        return action;
      }
      const action = playbackQueueAction(Boolean(candidate), tested.has(candidate) || size > 0 && candidate === original, radio, filled);
      if (action === 1) { tested.add(candidate); size++; }
      if (action === 2) filled = true;
      expected = playback + Number(action === 1);
      previousLive = allowLive;
      return action;
    },
    settle(next, queueSession, playback, allowLive, advance) {
      const candidate = idOf(next);
      if (token !== undefined) return Boolean(wasm.settle_queue_traversal(token, candidate, queueSession, playback, allowLive, advance));
      if (session !== queueSession || expected !== playback || candidate && previousLive !== allowLive) return false;
      if (candidate && advance) cursor = candidate;
      return true;
    }
  };
}

export function completedTrackAction(resolving, repeat, widget, audio) {
  return ranker?.completed_track_action?.(resolving, repeat, widget, audio) ??
    (resolving ? 0 : repeat && widget ? 2 : repeat && audio ? 3 : 1);
}

export function recordingResolutionPhase(edit, live, afterStudio, allowLive, artist, linked, cancelled) {
  return ranker?.recording_resolution_phase?.(edit, live, afterStudio, allowLive, artist, linked, cancelled) ??
    (cancelled ? 0 : edit ? Number(linked) : !afterStudio && !live ? 2 : !allowLive || !artist ? 0 : live && linked ? 3 : 4);
}

export function recordingLookupPlan(query, direct, album, albumLength, retry) {
  if (!query) return [];
  const flags = 1 | Number(direct) * 2 | Number(album) * 4 | Number(albumLength) * 8 | Number(retry) * 16;
  const fallback = [direct ? playbackHedgeDelay(2) : 0, direct ? 100 : 60, 0, 0,
    album ? 130 : -1, albumLength ? -1 : 150, retry ? 0 : -1];
  return fallback.map((delay, stage) => ranker?.recording_lookup_delay?.(stage, flags) ?? delay);
}

export function recordingBatchEnd(count, offset, cancelled) {
  return ranker?.recording_batch_end?.(count, offset, cancelled) ??
    (cancelled || offset >= count ? offset : Math.min(count, offset + 2));
}

export function recordingSearchDelay(stage, retry = false) {
  return ranker?.recording_search_delay?.(stage, retry) ??
    ([retry ? 0 : 65, 60, 130, 150, retry ? playbackHedgeDelay(4) : 160, 100, 120][stage] || 0);
}

export function beginRecordingAttempt() {
  const wasm = ranker;
  const token = wasm?.begin_recording_attempt?.();
  const ids = new Map();
  const fallback = new Map();
  const status = id => token === undefined ? (fallback.has(id) ? 1 + Number(fallback.get(id)) : 0) :
    wasm.recording_attempt_status(token, ids.get(id) || 0);
  return {
    has: id => status(id) !== 0,
    get: id => status(id) === 2,
    claim(id, artTrack, live, video, cancelled) {
      if (token !== undefined) {
        if (!ids.has(id)) ids.set(id, ids.size + 1);
        return Boolean(wasm.claim_recording_candidate(token, ids.get(id), artTrack, live, video, cancelled));
      }
      if (live || video || cancelled || fallback.has(id) && (fallback.get(id) || !artTrack)) return false;
      fallback.set(id, artTrack);
      return true;
    }
  };
}

let activeTimeline = -1, pendingTimelineSeek, timelineBackend;
const finitePosition = value => Number.isFinite(value) && value >= 0 ? value : 0;
const clampPosition = (value, duration) => Number.isFinite(duration) && duration >= 0 ? Math.min(value, duration) : value;
export function setAudioTimeline(source, resume, ready, duration) {
  timelineBackend = ranker?.set_audio_timeline ? ranker : undefined;
  if (timelineBackend) return timelineBackend.set_audio_timeline(source, resume, ready, duration);
  activeTimeline = source;
  resume = finitePosition(resume);
  pendingTimelineSeek = resume > 0 && !ready ? resume : undefined;
  return pendingTimelineSeek === undefined ? clampPosition(resume, duration) : NaN;
}
export function seekAudioTimeline(source, value, ready, duration) {
  if (timelineBackend) return timelineBackend.seek_audio_timeline(source, value, ready, duration);
  if (activeTimeline !== source || !Number.isFinite(value) || value < 0) return NaN;
  pendingTimelineSeek = ready ? undefined : value;
  return ready ? clampPosition(value, duration) : NaN;
}
export function completeAudioMetadata(source, duration) {
  if (timelineBackend) return timelineBackend.complete_audio_metadata(source, duration);
  if (source !== activeTimeline || !Number.isFinite(duration) || duration < 0) return NaN;
  const value = pendingTimelineSeek;
  pendingTimelineSeek = undefined;
  return value === undefined ? NaN : clampPosition(value, duration);
}
export function recoverAudioPosition(current, progress, duration) {
  return ranker?.recover_audio_position?.(current, progress, duration) ??
    clampPosition(finitePosition(current) || finitePosition(progress), duration);
}
export function playbackResultAction(expectedRequest, request, expectedQueue, queue, successful) {
  return ranker?.playback_result_action?.(expectedRequest, request, expectedQueue, queue, successful) ??
    (expectedRequest !== request || expectedQueue !== queue ? 0 : successful ? 1 : 2);
}

export const playbackEngine = () => ranker;

export function musicTimeline(lines,duration,isNote,scale=1){
  if(scale!==1 && !ranker?.scaled_timeline)return null;
  const n=lines.length;
  const ptr=ranker?.prepare_timeline?.(n);
  if(!ptr)return null;
  const values=new Float64Array(ranker.memory.buffer,ptr,7*n+2);
  for(let i=0;i<n;i++){
    const line=lines[i];
    values[3*i]=line.time;
    values[3*i+1]=line.end||0;
    values[3*i+2]=isNote(line.text)?-1:line.text.length;
  }
  const count=ranker.scaled_timeline?.(n,duration,scale) ?? ranker.build_timeline(n,duration);
  return Array.from({length:count},(_,i)=>{
    const pos=n*3+i*2;
    if(values[pos]<0)return {time:values[pos+1],text:"♪",note:true};
    const index=values[pos],line=lines[index];
    if(scale===1)return line;
    const scaled={...line,time:values[pos+1]};
    if(line.end)scaled.end=values[3*index+1];
    return scaled;
  });
}
export const lyricClock={
  scale:(r,d)=>ranker?.lyric_scale?.(r,d) ?? (r>=30 && Math.abs(d-r)>0.5 && Math.abs(d-r)<=Math.min(7,r*0.03)?d/r:1),
  correction:(p,o,s)=>ranker?.lyric_correction?.(p,o,s) ?? (o+(p-o)*(1-1/s)),
  delay:(next,now,rate)=>ranker?.lyric_delay?.(next,now,rate) ?? Math.max(16,Math.min(1500,(next-now)*1000/rate+2)),
  seek:(t,o)=>ranker?.lyric_seek?.(t,o) ?? Math.max(0,t+o),
  offset:v=>ranker?.lyric_offset?.(v) ?? Math.max(-30,Math.min(30,v||0))
};
export function lyricCandidates(items,duration){
  const n=items.length;
  if(!n)return [];
  const ptr=n<=65536 && ranker?.select_lyric_candidates && ranker.prepare_lyrics_matches(n);
  if(ptr){
    const rows=new Float64Array(ranker.memory.buffer,ptr,n*4);
    items.forEach(({bits,album,length,flags},i)=>rows.set([bits,Number(album),length,flags],4*i));
    const size=ranker.select_lyric_candidates(n,duration);
    const out=new Float64Array(ranker.memory.buffer,ptr,n*4);
    return Array.from({length:size},(_,i)=>({record:items[out[4*i+2]].record,mode:out[4*i]}));
  }
  return rankLyricsMatches(items.filter(x=>(x.bits&3)&&(x.bits&12)&&x.flags).map(x=>({
    ...x,identity:!(x.bits&4)?1:(x.bits&1)?3:2,
    distance:duration>0&&x.length>0?Math.abs(duration-x.length):-1
  })));
}

export function lyricFormat(mode,longest,lines,text,previous){
  if(ranker?.lyric_format)return ranker.lyric_format(mode,longest,lines,text,previous);
  if(mode===1)return 1;
  if(mode===3&&lines&&longest<=180)return 3;
  return text&&(!previous||(previous===2&&longest<=180))?2:0;
}

export function lyricQueries(title,artist,clean,primary){
  const plan=ranker?.lyric_query_plan?.(title!==clean,artist!==primary) ??
    (title!==clean||artist!==primary?7:5);
  return [{track_name:title,artist_name:artist},{track_name:clean,artist_name:primary},
    {q:clean+" "+primary}].filter((_,i)=>plan&(1<<i));
}

export function vocalAnchor(lines,heard){
  if(!ranker?.prepare_word_anchor || !Array.isArray(heard))return null;
  const tokens=s=>String(s||"").normalize("NFKC").toLowerCase().replace(/['’]/g,"").match(/[\p{L}\p{N}]+/gu)||[];
  const verses=lines.filter(l=>!l.note&&tokens(l.text).length&&l.time<75).slice(0,10);
  const words=[];
  for(const row of heard){
    if(!Number.isFinite(row.time))continue;
    for(const word of tokens(row.text))words.push([word,row.time]);
    if(words.length>=512){words.length=512;break;}
  }
  const ptr=ranker.prepare_word_anchor(words.length);
  if(!ptr||!verses.length)return null;
  const values=new Float64Array(ranker.memory.buffer,ptr,8+2*words.length);
  const shifts=[];
  for(let k=0;k<verses.length;k++){
    const expected=verses.slice(k,k+3).flatMap(l=>tokens(l.text)).slice(0,8);
    if(new Set(expected).size<3)continue;
    expected.forEach((w,i)=>values[i]=expected.indexOf(w)+1);
    words.forEach(([word,time],i)=>{
      values[8+i*2]=expected.indexOf(word)+1;
      values[9+i*2]=time;
    });
    const time=ranker.first_word_time(expected.length,words.length,verses[k].time);
    if(time>=0)shifts.push({k,shift:time-verses[k].time});
  }
  if(shifts.length<2||!ranker.fit_vocal_clock)return null;
  const buf=ranker.prepare_word_anchor(shifts.length);
  const pairs=new Float64Array(ranker.memory.buffer,buf,2*shifts.length);
  shifts.forEach(({k,shift},i)=>pairs.set([verses[k].time,shift],2*i));
  if(!ranker.fit_vocal_clock(shifts.length))return null;
  const [offset,scale]=new Float64Array(ranker.memory.buffer,buf,2);
  const reference=verses[0].time;
  const onsets=new Map(shifts.map(({k,shift})=>[verses[k].time,verses[k].time+shift]));
  return {time:reference*scale+offset,reference,scale,offset,onsets};
}
export function cachedLyrics(key, result){
  if(!ranker?.lyric_cache_input)return;
  const encoder=new TextEncoder();
  const k=encoder.encode(key);
  const data=result?encoder.encode(JSON.stringify(result)):null;
  const size=k.length+(data?.length||0);
  const ptr=ranker.lyric_cache_input(size);
  if(!ptr)return;
  const buf=new Uint8Array(ranker.memory.buffer,ptr,size);
  buf.set(k);
  if(data){
    buf.set(data,k.length);
    ranker.lyric_cache_put(k.length);
    return;
  }
  const n=ranker.lyric_cache_get();
  if(n){
    const out=ranker.lyric_cache_input(n);
    return JSON.parse(new TextDecoder().decode(new Uint8Array(ranker.memory.buffer,out,n)));
  }
}

export function trimLyrics(){
  preparedLyricLines=undefined;
  ranker?.lyric_cache_trim?.();
}

export function lyricWakeup(lines,now,rate,running,previous,pending){
  if(preparedLyricLines!==lines)timedLineIndex(lines,now);
  if(ranker?.lyric_wakeup && preparedLyricLines===lines)
    return ranker.lyric_wakeup(lines.length,now,rate,running,previous,pending);
  const index=timedLineIndex(lines,now);
  if(pending&&running&&index===previous)return -1;
  const next=lines[index+1];
  return (index+1)*2048+(next&&running&&rate>0?Math.ceil(lyricClock.delay(next.time,now,rate)):0);
}
export function lyricScroll(top,height,row,scroll){
  return ranker?.lyric_scroll?.(top,height,row,scroll)??Math.max(0,scroll+top-(height-row)*0.35);
}
