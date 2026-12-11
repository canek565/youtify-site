"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let code = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function replace(before, after) {
  if (!code.includes(before)) throw new Error("Missing recording resolution anchor: " + before);
  code = code.replace(before, () => after);
}
replace("import { createMixPlanner,", "import { recordingResolutionPhase, recordingLookupPlan, recordingSearchDelay, recordingBatchEnd, beginRecordingAttempt, createMixPlanner,");
if (code.includes("async function findPlayableRecording(track, excluded")) {
  replace(`  if (track.platform === "youtube" && linked && !isLiveTrack(linked) && api.isSelectedMusicEdit(track)) {
    if (excluded.includes(linked.youtubeId)) return null;`, `  const edit = Boolean(track.platform === "youtube" && linked && !isLiveTrack(linked) && api.isSelectedMusicEdit(track));
  const linkedAvailable = Boolean(linked?.youtubeId && !excluded.includes(linked.youtubeId));
  const phase = afterStudio => recordingResolutionPhase(edit, requestedLive, afterStudio, requestedLive || !studioOnly,
    Boolean(track.artist || linked), linkedAvailable, Boolean(selection?.cancelled));
  const action = phase(false);
  if (!action) return null;
  if (action === 1) {`);
  replace(`  const seen = new Map(excluded.map(id => [id, true]));
  const searches`, `  const ignored = new Set(excluded);
  const attempt = beginRecordingAttempt();
  const seen = { has: id => ignored.has(id) || attempt.has(id), get: id => ignored.has(id) || attempt.get(id) };
  const searches`);
  replace("if (needsAlbumLength && linked) seen.set(linked.youtubeId, true);", "if (needsAlbumLength && linked) ignored.add(linked.youtubeId);");
  replace(`      if (!candidate.youtubeId || (seen.has(candidate.youtubeId) && (liveFallback || !artTrack || seen.get(candidate.youtubeId))) ||
          !api.matchesPlaybackRecording(recording, candidate, liveFallback)) continue;
      seen.set(candidate.youtubeId, artTrack || liveFallback);`, `      const id = candidate.youtubeId;
      if (!id || ignored.has(id) || (liveFallback && seen.has(id)) ||
          !api.matchesPlaybackRecording(recording, candidate, liveFallback) ||
          !attempt.claim(id, artTrack || liveFallback, false, false, Boolean(selection?.cancelled || studioFound))) continue;`);
  replace(`      if (offset >= ranked.length || selection?.cancelled || studioFound) return null;
      const first = tryCandidates(ranked.slice(offset, offset + 2), liveFallback, useAlbumLength);
      return offset + 2 < ranked.length
        ? firstPlayable(first, () => tryBatch(offset + 2), excluded.length ? playbackHedgeDelay(4) : 160)`, `      const end = recordingBatchEnd(ranked.length, offset, Boolean(selection?.cancelled || studioFound));
      if (end === offset) return null;
      const first = tryCandidates(ranked.slice(offset, end), liveFallback, useAlbumLength);
      return end < ranked.length
        ? firstPlayable(first, () => tryBatch(end), recordingSearchDelay(4, Boolean(excluded.length)))`);
  const from = code.indexOf("  const findStudio = () => query ?");
  const to = code.indexOf("\nfunction shuffleTracks", from);
  if (from < 0 || to < 0) throw new Error("Missing Windows recording stages");
  const stages = code.slice(from, to)
    .replace(", 180)", ", recordingSearchDelay(1))")
    .replace("excluded.length ? 0 : 100", "recordingSearchDelay(0, Boolean(excluded.length))")
    .replace("    280", "    recordingSearchDelay(2)")
    .replace("if (requestedLive)", "if (action === 3 || action === 4)")
    .replace("const direct = linked ?", "const direct = action === 3 ?")
    .replace(", 100) : direct", ", recordingSearchDelay(5)) : direct")
    .replace("), 200) : await studioSources", "), recordingSearchDelay(3)) : await studioSources")
    .replace("if (studioOnly || selection?.cancelled)", "if (!phase(true))")
    .replace(", 120) : live", ", recordingSearchDelay(6)) : live");
  code = code.slice(0, from) + stages + code.slice(to);
  fs.writeFileSync(file, code);
  process.exit(0);
}
replace(`  if (track.platform === "youtube" && selected && !isLiveTrack(selected) && api.isSelectedMusicEdit(track)) {
    if (excluded.includes(selected.youtubeId)) return null;`, `  const edit = Boolean(track.platform === "youtube" && selected && !isLiveTrack(selected) && api.isSelectedMusicEdit(track));
  const linked = Boolean(selected?.youtubeId && !excluded.includes(selected.youtubeId));
  const phase = afterStudio => recordingResolutionPhase(edit, requestedLive, afterStudio, allowLive,
    Boolean(track.artist), linked, Boolean(selection?.cancelled));
  const action = phase(false);
  if (!action) return null;
  if (action === 1) {`);
replace(`  const primary = requestedLive ? null : await findPrimaryRecording(track, excluded, selection);
  if (primary || selection?.cancelled || !allowLive || !track.artist) return primary;
  if (requestedLive && selected?.youtubeId && !excluded.includes(selected.youtubeId)) {`, `  const primary = action === 2 ? await findPrimaryRecording(track, excluded, selection) : null;
  if (primary) return primary;
  const fallback = phase(true);
  if (!fallback) return null;
  if (fallback === 3) {`);
replace(`  for (let offset = 0; offset < ranked.length && !selection?.cancelled; offset += 2) {
    const source = await Promise.any(ranked.slice(offset, offset + 2).map(async candidate => {`,
  `  for (let offset = 0; offset < ranked.length;) {
    const end = recordingBatchEnd(ranked.length, offset, Boolean(selection?.cancelled));
    if (end === offset) break;
    const source = await Promise.any(ranked.slice(offset, end).map(async candidate => {`);
replace(`    if (source) return source;
  }
  return null;
}
async function findPrimaryRecording`, `    if (source) return source;
    offset = end;
  }
  return null;
}
async function findPrimaryRecording`);
replace(`  const seen = new Map();
  const expected = {`, `  const seen = beginRecordingAttempt();
  const expected = {`);
replace(`  let searchTimer;
  let studioTimer;

  const tryStream = async (candidate, exact, useAlbumLength = false) => {
    if (isLiveTrack(candidate) || candidate.musicVideoType === "MUSIC_VIDEO_TYPE_OMV") {
      throw new Error("Recording type excluded");
    }
    const artTrack = candidate.musicVideoType === "MUSIC_VIDEO_TYPE_ATV";
    if (selection?.cancelled || finished || (seen.has(candidate.youtubeId) && (!artTrack || seen.get(candidate.youtubeId)))) {
      throw new Error("Recording already tried");
    }
    seen.set(candidate.youtubeId, artTrack);`, `  const inactive = () => Boolean(selection?.cancelled || finished);
  const timers = [];
  const after = delay => new Promise(resolve => {
    timers.push(window.setTimeout(resolve, delay));
  });

  const tryStream = async (candidate, exact, useAlbumLength = false) => {
    if (!seen.claim(candidate.youtubeId, candidate.musicVideoType === "MUSIC_VIDEO_TYPE_ATV",
      isLiveTrack(candidate), candidate.musicVideoType === "MUSIC_VIDEO_TYPE_OMV", inactive())) {
      throw new Error("Recording unavailable or already tried");
    }`);
replace(`      if (selection?.cancelled || finished || offset >= ranked.length) return Promise.reject(new Error("No matching recording"));
      const batch = Promise.any(ranked.slice(offset, offset + 2).map(candidate => tryStream(candidate, false, useAlbumLength)));
      if (offset + 2 >= ranked.length) return batch;`, `      const end = recordingBatchEnd(ranked.length, offset, inactive());
      if (end === offset) return Promise.reject(new Error("No matching recording"));
      const batch = Promise.any(ranked.slice(offset, end).map(candidate => tryStream(candidate, false, useAlbumLength)));
      if (end >= ranked.length) return batch;`);
replace("        return tryBatch(offset + 2);", "        return tryBatch(end);");
const start = code.indexOf("  const fallback = direct");
const end = code.indexOf("\nfunction shuffleTracks", start);
if (start < 0 || end < 0) throw new Error("Missing recording lookup stages");
code = code.slice(0, start) + `  const plans = recordingLookupPlan(Boolean(query), Boolean(direct), Boolean(albumQuery), needsAlbumLength, Boolean(excluded.length));
  let songs, published;
  const songCatalog = () => songs ??= api.searchSongs(query, true).catch(() => []);
  const publishedCatalog = () => published ??= api.searchPublished(query).catch(() => []);
  const lookup = [
    async delay => {
      if (direct) {
        const needed = await Promise.race([after(delay).then(() => true), direct.then(() => false, () => true)]);
        if (!needed) throw new Error("Direct recording ready");
      }
      return search(phrase => api.searchYoutube(phrase, false));
    },
    delay => after(delay).then(() => search(phrase => api.searchStudio(phrase, true)).catch(() => search(api.searchStudio))),
    () => search(songCatalog, needsAlbumLength),
    () => search(publishedCatalog, needsAlbumLength),
    delay => after(delay).then(() => search(() => api.searchSongs(albumQuery), needsAlbumLength)),
    delay => after(delay).then(() => Promise.any([
      search(publishedCatalog, true, true),
      search(songCatalog, true, true)
    ])),
    () => search(api.searchStudio)
  ];
  const pending = plans.flatMap((delay, stage) => delay < 0 ? [] : [lookup[stage](delay)]);
  if (direct) pending.unshift(direct);
  try {
    return await Promise.any(pending).catch(() => null);
  } finally {
    finished = true;
    timers.forEach(timer => window.clearTimeout(timer));
  }
}` + code.slice(end);
fs.writeFileSync(file, code);
