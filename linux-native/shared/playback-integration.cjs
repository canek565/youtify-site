"use strict";

const fs = require("node:fs");
const path = require("node:path");
const [backend, renderer] = process.argv.slice(2);
const read = file => fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function replace(code, before, after) {
  if (!code.includes(before)) throw new Error("Missing integration anchor: " + before);
  return code.replace(before, () => after);
}

let main = read(backend);
main = replace(main, '  desktop.ipcMain.handle("search:songs", async (_event, query, forPlayback) => {',
  `  desktop.ipcMain.handle("search:songs", async (_event, query, forPlayback) => {
    if (forPlayback === "soundcloud") return require("../soundcloud-catalog.cjs").searchSoundCloud(query);`);
fs.copyFileSync(path.join(__dirname, "soundcloud-catalog.cjs"), path.resolve(path.dirname(backend), "../soundcloud-catalog.cjs"));
fs.writeFileSync(backend, main);

let code = read(renderer);
const update = (before, after) => { code = replace(code, before, after); };
update("import { recordingResolutionPhase,", "import { setAudioTimeline, seekAudioTimeline, completeAudioMetadata, recoverAudioPosition, playbackResultAction, recordingResolutionPhase,");
update("  const pendingSeek = reactExports.useRef(null);\n", "");
update("    pendingSeek.current = null;\n    if (!currentSource) {", "    if (!currentSource) {\n      setAudioTimeline(-1, 0, false, NaN);");
update(`    if (resumeAt > 0 && audio.readyState < 1) {
      pendingSeek.current = resumeAt;
    } else {
      audio.currentTime = resumeAt;
    }`, `    const position = setAudioTimeline(currentSource.requestId, resumeAt, audio.readyState >= 1, audio.duration);
    if (Number.isFinite(position)) audio.currentTime = position;`);
update(`          if (pendingSeek.current !== null && Number.isFinite(value)) {
            audio.currentTime = Math.min(pendingSeek.current, value);
            pendingSeek.current = null;
          }`, `          const source = useStore.getState().currentSource;
          if (!source || audio.getAttribute("src") !== source.url || audio.readyState < 1) return;
          const position = completeAudioMetadata(source.requestId, value);
          if (Number.isFinite(position)) audio.currentTime = position;`);
update(`          setDuration(Number.isFinite(value) ? value : 0);
          const source = useStore.getState().currentSource;
          if (!source || audio.getAttribute("src") !== source.url || audio.readyState < 1) return;`,
  `          const source = useStore.getState().currentSource;
          if (!source || audio.getAttribute("src") !== source.url || audio.readyState < 1) return;
          setDuration(Number.isFinite(value) ? value : 0);`);
update(`    else if (audio && Number.isFinite(audio.duration)) audio.currentTime = value;
    setProgress(value);`, `    else if (audio) {
      const source = useStore.getState().currentSource;
      if (!source) return;
      const position = seekAudioTimeline(source.requestId, value, audio.readyState >= 1, audio.duration);
      if (Number.isFinite(position)) audio.currentTime = position;
    }
    if (Number.isFinite(value) && value >= 0) setProgress(value);`);
update('currentSource: { ...source, trackKey: key,', 'currentSource: { ...source, requestId, trackKey: key,');
update('    if (requestId !== playbackEpoch()) return false;\n    if (full) {',
  `    const commit = playbackResultAction(requestId, playbackEpoch(), 0, 0, Boolean(full));
    if (!commit) return false;
    if (commit === 1) {`);
update('excluded, audio.currentTime || state.progress || 0).then(recovered => {\n        if (!recovered && playbackEpoch() === requestId && playbackEpoch(true) === session) void useStore.getState().next(true);',
  `excluded, recoverAudioPosition(audio.currentTime, state.progress, audio.duration)).then(recovered => {
        if (playbackResultAction(requestId, playbackEpoch(), session, playbackEpoch(true), Boolean(recovered)) === 2) void useStore.getState().next(true);`);

update('function officialSoundCloudRecording(track) {', `function officialSoundCloudRecording(track) {
  if (track.platform === "soundcloud") {
    try {
      const url = new URL(track.soundCloudUrl || track.externalUrl);
      if (url.origin === "https://soundcloud.com" && !url.username && !url.password &&
          /^\\/[\\w-]+\\/[\\w-]+$/.test(url.pathname)) return url.origin + url.pathname;
    } catch {}
  }`);
update('progress: resumeAt, duration: 155, soundCloudRecording', 'progress: resumeAt, duration: track.platform === "soundcloud" ? track.durationMs / 1000 : 155, soundCloudRecording');
update('    const spotifyEnabled = get().config.spotifyEnabled;\n    const searchLibraryMatches', `    if (/^(?:https:\\/\\/)?(?:(?:www\\.|m\\.|on\\.)?soundcloud\\.com|snd\\.sc)\\//i.test(q2)) {
      const url = q2.startsWith("https://") ? q2 : "https://" + q2;
      set({ submittedQuery: q2, sourceMode: "all", results: [], artists: [], artistResults: [], searchLibraryMatches: [],
        spotifyResults: [], spotifyNextOffset: null, loadingMore: false, deezerOffset: 0, errors: {},
        loading: { spotify: false, youtube: false, deezer: false, soundcloud: true } });
      try {
        const tracks = await api.searchSongs(url, "soundcloud");
        if (requestId === searchRequestId) set({ results: tracks, errors: tracks.length ? {} : { soundcloud: tr("Трек SoundCloud недоступен") } });
      } catch {
        if (requestId === searchRequestId) set({ errors: { soundcloud: tr("Трек SoundCloud недоступен") } });
      } finally {
        if (requestId === searchRequestId) set({ loading: { spotify: false, youtube: false, deezer: false, soundcloud: false } });
      }
      return;
    }
    const spotifyEnabled = get().config.spotifyEnabled;
    const searchLibraryMatches`);
update('    void api.searchSongs(q2).then(addSongs).catch(() => []);',
  `    void api.searchSongs(q2).then(addSongs).catch(() => []);
    void api.searchSongs(q2, "soundcloud").then(tracks => {
      if (requestId !== searchRequestId || !tracks.length) return;
      set(state => ({ results: [...state.results.filter(track => track.platform !== "soundcloud"), ...tracks] }));
    }).catch(() => {});`);
update('["all", "spotify", "youtube", "deezer"].map((mode)', '["all", "spotify", "youtube", "deezer", "soundcloud"].map((mode)');
update('mode === "youtube" ? "YouTube Music" : "Deezer"', 'mode === "youtube" ? "YouTube Music" : mode === "soundcloud" ? "SoundCloud" : "Deezer"');
update('    (loading.spotify || loading.youtube || loading.deezer) &&', `    loading.soundcloud && jsxRuntimeExports.jsx("div", { className: "loading-line", role: "status", children: tr("Ищем в SoundCloud…") }),
    errors.soundcloud && jsxRuntimeExports.jsx("div", { className: "error-box", role: "status", children: errors.soundcloud }),
    (loading.spotify || loading.youtube || loading.deezer) &&`);
update('        " YouTube Music ",\n        /* @__PURE__ */ jsxRuntimeExports.jsx("i", {}),', `        " YouTube Music ",
        jsxRuntimeExports.jsx("span", { children: tr("SoundCloud по ссылке") }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("i", {}),`);
const chips = '            availableOn.includes("deezer") && /* @__PURE__ */ jsxRuntimeExports.jsx(';
update(chips, `            track.platform === "soundcloud" && jsxRuntimeExports.jsx("button", {
              className: "source-chip", title: "SoundCloud", onClick: () => void play(track), children: "SC"
            }),
` + chips);

const widgetStart = code.indexOf("function SoundCloudPlayer(");
const widgetEnd = code.indexOf("\nfunction ", widgetStart + 1);
if (widgetStart < 0 || widgetEnd < 0) throw new Error("Missing SoundCloud player");
let widget = code.slice(widgetStart, widgetEnd);
if (widget.includes('void state.play(state.current, "youtube", true, [], state.progress, true);')) {
  widget = widget.replace('void state.play(state.current, "youtube", true, [], state.progress, true);',
    `if (state.current.platform === "soundcloud") {
        state.showToast(tr("Не удалось запустить аудио"));
        if (state.playlistId) void state.next(true);
      } else {
        void state.play(state.current, "youtube", true, [], state.progress, true);
      }`);
} else {
  widget = replace(widget, 'if (method === "error") state.showToast(tr("Не удалось запустить аудио"));',
    `if (method === "error") {
          state.showToast(tr("Не удалось запустить аудио"));
          if (state.current?.platform === "soundcloud" && state.playlistId) void state.next(true);
        }`);
}
code = code.slice(0, widgetStart) + widget + code.slice(widgetEnd);

const playlistStart = code.indexOf("function PlaylistView(");
const playlistEnd = code.indexOf("\nfunction CompilationView(", playlistStart);
if (playlistStart < 0 || playlistEnd < 0) throw new Error("Missing playlist");
const playlist = code.slice(playlistStart, playlistEnd);
const endSection = "        ] })";
const lastSection = playlist.lastIndexOf(endSection);
if (lastSection < 0) throw new Error("Missing playlist track section");
const at = lastSection + endSection.length;
const shelf = `,
        !readOnly && playlist.tracks.length > 0 && jsxRuntimeExports.jsx(PlaylistSuggestions, { playlist, onOpenTrackArtist }, playlist.id)`;
code = code.slice(0, playlistStart) + playlist.slice(0, at) + shelf + playlist.slice(at) + code.slice(playlistEnd);
update("function CompilationView(", `function PlaylistSuggestions({ playlist, onOpenTrackArtist }) {
  const activeQueue = useStore(state => state.playlistId === playlist.id);
  const radio = useStore(state => state.playlistRadio);
  const mix = useStore(state => state.homeMix);
  const allowLive = useStore(state => state.config.allowLiveVersions);
  const [tracks, setTracks] = reactExports.useState([]);
  const [loading, setLoading] = reactExports.useState(false);
  const sentinel = reactExports.useRef(null);
  reactExports.useEffect(() => {
    let alive = true;
    const names = [...new Set(playlist.tracks.slice(-30).map(track => track.artist).filter(Boolean))].slice(-6);
    if (!names.length) return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      setLoading(true);
      void api.getRecommendations(names).then(bundle => {
        if (alive) setTracks(bundle.tracks || []);
      }).catch(() => {}).finally(() => { if (alive) setLoading(false); });
    }, { rootMargin: "160px" });
    if (sentinel.current) observer.observe(sentinel.current);
    return () => { alive = false; observer.disconnect(); };
  }, [playlist.tracks]);
  const candidates = pickRecommendationItems([...(activeQueue ? radio : []), ...tracks, ...mix], playlistTrackIdentity, 12, {
    excluded: new Set(playlist.tracks.map(playlistTrackIdentity)),
    allowed: item => (allowLive || !isLiveTrack(item)) && !isRemixOrCover(item)
  });
  return jsxRuntimeExports.jsxs("section", { className: "home-section playlist-suggestions", ref: sentinel, children: [
    jsxRuntimeExports.jsx("h2", { children: tr("Рекомендации") }),
    candidates.length ? jsxRuntimeExports.jsx("div", { className: "track-grid compact-grid", children: candidates.map(track =>
      jsxRuntimeExports.jsx(TrackCard, { track, onOpenTrackArtist }, track.id)) }) :
      jsxRuntimeExports.jsx("div", { className: "artist-empty", role: "status",
        children: loading ? tr("Ищем музыку") : tr("Пока нет рекомендаций") })
  ] });
}
function CompilationView(`);
fs.writeFileSync(renderer, code);
