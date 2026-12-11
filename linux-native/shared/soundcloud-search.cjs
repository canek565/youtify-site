"use strict";

const fs = require("node:fs");
const path = require("node:path");
const [backend, renderer] = process.argv.slice(2);
const read = file => fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function replace(code, before, after) {
  if (!code.includes(before)) throw new Error("Missing SoundCloud search anchor: " + before);
  return code.replace(before, () => after);
}
const main = replace(read(backend),
  'if (forPlayback === "soundcloud") return require("../soundcloud-catalog.cjs").searchSoundCloud(query);',
  `if (forPlayback === "soundcloud" || forPlayback === "soundcloud-official") {
      return require("../soundcloud-catalog.cjs").searchSoundCloud(query, forPlayback === "soundcloud-official");
    }`);
const catalog = path.resolve(path.dirname(backend), "../soundcloud-catalog.cjs");
const catalogContents = replace(read(path.join(__dirname, "soundcloud-catalog.cjs")),
  "durationMs:Number(track.duration) || 0", "durationMs:Number(track.duration) || 0, verifiedUploader:track.user.verified === true");

let code = read(renderer);
const update = (before, after) => { code = replace(code, before, after); };
update('api.searchSongs(track.artist + " " + api.playbackTitle(track), "soundcloud")',
  'api.searchSongs(track.artist + " " + api.playbackTitle(track), "soundcloud-official")');
code = code.replaceAll("results: [],", "results: [], soundCloudResults: [],");
update('set({ results: tracks, errors: tracks.length', 'set({ soundCloudResults: tracks, errors: tracks.length');
update('      submittedQuery: q2, searchLibraryMatches,', '      submittedQuery: q2, searchLibraryMatches, soundCloudResults: [],');
update('loading: { spotify: spotifyEnabled, youtube: true, deezer: true }',
  'loading: { spotify: spotifyEnabled, youtube: true, deezer: true, soundcloud: true }');
update(`    void api.searchSongs(q2, "soundcloud").then(tracks => {
      if (requestId !== searchRequestId || !tracks.length) return;
      set(state => ({ results: [...state.results.filter(track => track.platform !== "soundcloud"), ...tracks] }));
    }).catch(() => {});`,
  `    void api.searchSongs(q2, "soundcloud").then(tracks => {
      if (requestId === searchRequestId) set({ soundCloudResults: tracks });
    }).catch(() => {
      if (requestId === searchRequestId) set(state => ({ errors: { ...state.errors, soundcloud: tr("Не удалось загрузить результаты SoundCloud") } }));
    }).finally(() => {
      if (requestId === searchRequestId) set(state => ({ loading: { ...state.loading, soundcloud: false } }));
    });`);
update('      loading: { spotify: false, youtube: false, deezer: false },\n      errors: spotifyResult',
  '      loading: { ...state.loading, spotify: false, youtube: false, deezer: false },\n      errors: spotifyResult');
update('  const results = useStore((state) => state.results);\n  const spotifyResults',
  '  const results = useStore((state) => state.results);\n  const soundCloudResults = useStore(state => state.soundCloudResults);\n  const spotifyResults');
update(`  const filtered = sourceMode === "spotify" ? [] : results.filter(
    (track) => sourceMode === "all" || (track.availableOn ?? [track.platform]).includes(sourceMode)
  );`,
  `  const filtered = sourceMode === "spotify" ? [] : sourceMode === "soundcloud" ? soundCloudResults :
    sourceMode === "all" ? [...results.slice(0, 4), ...soundCloudResults, ...results.slice(4)] :
    results.filter(track => (track.availableOn ?? [track.platform]).includes(sourceMode));`);
update('tr("SoundCloud по ссылке")', '"SoundCloud"');
update('sourceMode !== "spotify" && artistResults.length', 'sourceMode !== "spotify" && sourceMode !== "soundcloud" && artistResults.length');
update('    (loading.spotify || loading.youtube || loading.deezer) &&',
  '    sourceMode !== "soundcloud" && (loading.spotify || loading.youtube || loading.deezer) &&');
update('    (errors.spotify || errors.youtube || errors.deezer) &&',
  '    sourceMode !== "soundcloud" && (errors.spotify || errors.youtube || errors.deezer) &&');
update('      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "load-more-wrap",',
  '      sourceMode !== "soundcloud" && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "load-more-wrap",');
update('    !loading.spotify && !loading.youtube && !loading.deezer && filtered.length === 0',
  '    !loading.soundcloud && (sourceMode === "soundcloud" || !loading.spotify && !loading.youtube && !loading.deezer) && filtered.length === 0');
fs.writeFileSync(backend, main);
fs.writeFileSync(catalog, catalogContents);
fs.writeFileSync(renderer, code);
