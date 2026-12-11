"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let code = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function replace(before, after) {
  if (!code.includes(before)) throw new Error("Missing playback controller anchor: " + before);
  code = code.replace(before, after);
}
replace("import { updateLibraryItem,", "import { playbackEpoch, playbackStartRoute, playbackRecoveryRoute, playbackQueueAction, rankPersonalMix, updateLibraryItem,");
replace("let playRequestId = 0;\n", "");
replace("let playlistSession = 0;\n", "");
code = code.replace(/\+\+playRequestId|playRequestId\+\+/g, "playbackEpoch(false, true)")
  .replace(/playlistSession\+\+/g, "playbackEpoch(true, true)")
  .replace(/\bplayRequestId\b/g, "playbackEpoch()")
  .replace(/\bplaylistSession\b/g, "playbackEpoch(true)");
replace('    if (state.currentSource?.trackKey === key && !state.currentSource.liveFallback && (!prefer || state.currentSource.platform === prefer)) {',
  '    const cached = excluded.length ? null : cachedStream(key);\n' +
  '    const sameSource = state.currentSource?.trackKey === key && !state.currentSource.liveFallback && (!prefer || state.currentSource.platform === prefer);\n' +
  '    const route = playbackStartRoute(sameSource, Boolean(cached && !cached.liveFallback), requestedLive, excluded.length > 0);\n' +
  '    if (route === 1) {');
replace('    const cached = excluded.length ? null : cachedStream(key);\n    if (!requestedLive && cached && !cached.liveFallback) {',
  '    if (route === 2) {');
replace('    if (!state.current || !source || state.resolving || audio.getAttribute("src") !== source.url) return;',
  '    const route = playbackRecoveryRoute(Boolean(state.current && source), state.resolving,\n' +
  '      Boolean(source && audio.getAttribute("src") === source.url), Boolean(source?.youtubeId));\n' +
  '    if (!route) return;');
replace('    if (source.youtubeId) {\n      const requestId = playbackEpoch() + 1;',
  '    if (route === 1) {\n      const requestId = playbackEpoch() + 1;');
replace('      if (!track) {\n        if (!usesPlaylistRadio(state) || preparedRadio) break;',
  '      const action = playbackQueueAction(Boolean(track), Boolean(track && (tried.has(track.id) || tried.size && track.id === original.id)),\n' +
  '        usesPlaylistRadio(state), preparedRadio);\n' +
  '      if (action === 0) break;\n' +
  '      if (action === 2) {');
replace('      if (tried.has(track.id) || tried.size && track.id === original.id) break;\n', '');

const start = code.indexOf("  refreshHomeMix: async () => {");
const end = code.indexOf("\n  loadRecommendations:", start);
if (start < 0 || end < 0) throw new Error("Missing home mix");
code = code.slice(0, start) + [
  '  refreshHomeMix: async () => {',
  '    const state = get();',
  '    const session = profileSession;',
  '    const recent = state.userData.recentTracks;',
  '    if (recent.length + state.liked.length < 5 && artistSubscriptions(state).length === 0) { set({ homeMix: [] }); return; }',
  '    if (homeMixInFlight) return;',
  '    const artistOf = track => artistProfileKey(canonicalArtist(track.artist));',
  '    const tastes = new Map();',
  '    const add = (name, weight) => {',
  '      const key = artistOf({ artist: name });',
  '      if (!key) return;',
  '      tastes.set(key, { name: name.trim(), score: (tastes.get(key)?.score || 0) + weight });',
  '    };',
  '    state.liked.slice(0, 60).forEach(track => add(track.artist, 5));',
  '    recent.slice(0, 30).forEach((track, index) => add(track.artist, index < 8 ? 4 : 2));',
  '    artistSubscriptions(state).forEach(artist => add(artist.name, 7));',
  '    const names = [...tastes.values()].sort((a,b) => b.score - a.score).slice(0, 8).map(item => item.name);',
  '    if (names.length === 0) return;',
  '    homeMixInFlight = true;',
  '    set({ loadingHomeMix: true });',
  '    try {',
  '      const first = await api.getRecommendations(names);',
  '      if (session !== profileSession) return;',
  '      const relatedNames = first.artists.filter(artist => !tastes.has(artistOf({ artist: artist.name }))).slice(0, 4).map(artist => artist.name);',
  '      const second = relatedNames.length ? await api.getRecommendations(relatedNames).catch(() => ({ tracks: [] })) : { tracks: [] };',
  '      if (session !== profileSession) return;',
  '      const keyOf = track => normalize(canonicalTitle(track.title)) + "|" + artistOf(track);',
  '      const played = new Set(recent.slice(0, 8).map(keyOf));',
  '      const related = new Set(relatedNames.map(artist => artistOf({ artist })));',
  '      const candidates = pickRecommendationItems([...first.tracks, ...second.tracks], keyOf, first.tracks.length + second.tracks.length,',
  '        { allowed: track => (get().config.allowLiveVersions || !isLiveTrack(track)) && !isRemixOrCover(track), shuffle: "after" });',
  '      const homeMix = rankPersonalMix(candidates, artistOf, track => {',
  '        const affinity = tastes.get(artistOf(track))?.score || 0;',
  '        return (affinity ? 30 + Math.min(affinity, 20) : related.has(artistOf(track)) ? 18 : 0) - (played.has(keyOf(track)) ? 20 : 0);',
  '      }, 12);',
  '      set({ homeMix });',
  '      playsSinceMix = 0;',
  '    } catch {} finally {',
  '      if (session === profileSession) { homeMixInFlight = false; set({ loadingHomeMix: false }); }',
  '    }',
  '  },'
].join("\n") + code.slice(end);
fs.writeFileSync(file, code);
