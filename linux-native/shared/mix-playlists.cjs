"use strict";

const fs = require("node:fs");
const [backend, renderer] = process.argv.slice(2);
const read = file => fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function replace(code, before, after) {
  if (!code.includes(before)) throw new Error("Missing mix playlist anchor: " + before);
  return code.replace(before, () => after);
}
function replaceRange(code, begin, end, after) {
  const start = code.indexOf(begin);
  const stop = code.indexOf(end, start);
  if (start < 0 || stop < 0) throw new Error("Missing mix playlist range: " + begin);
  return code.slice(0, start) + after + code.slice(stop);
}

let main = read(backend);
main = replace(main, 'async function getRecommendations(names) {', `const mixAlbumGenres = new Map();
function albumGenre(albumId) {
  if (!albumId) return Promise.resolve(null);
  if (mixAlbumGenres.has(albumId)) return mixAlbumGenres.get(albumId);
  if (mixAlbumGenres.size >= 128) mixAlbumGenres.delete(mixAlbumGenres.keys().next().value);
  const pending = fetchDeezer("album/" + albumId).then(album => {
    const genre = (album.genres?.data || []).find(item => item.id && item.name);
    if (!genre && mixAlbumGenres.get(albumId) === pending) mixAlbumGenres.delete(albumId);
    return genre || null;
  }).catch(() => {
    if (mixAlbumGenres.get(albumId) === pending) mixAlbumGenres.delete(albumId);
    return null;
  });
  mixAlbumGenres.set(albumId, pending);
  return pending;
}
async function getRecommendations(names) {
  const withGenres = Array.isArray(names?.mixArtists);
  if (withGenres) names = names.mixArtists;`);
main = replace(main, '      return { name, tracks, artists };', `      if (!withGenres || top.status !== "fulfilled") return { name, tracks, artists };
      const raw = top.value?.data || [];
      const albums = [...new Set(raw.map(row => row.album?.id).filter(Boolean))].slice(0, 2);
      const metadata = await Promise.all(albums.map(albumGenre));
      const genres = new Map(albums.map((album, index) => [album, metadata[index]]));
      const weights = new Map();
      for (const row of raw) {
        const genre = genres.get(row.album?.id);
        if (genre) weights.set(genre, (weights.get(genre) || 0) + 1);
      }
      const genre = [...weights].sort((a,b) => b[1] - a[1])[0]?.[0];
      const albumByTrack = new Map(raw.map(row => ["dz:" + row.id, row.album?.id]));
      return { name, genre, artists, tracks: tracks.map(track => ({
        ...track, mixGenre: genres.get(albumByTrack.get(track.id)) || genre
      })) };`);
fs.writeFileSync(backend, main);

let ui = read(renderer);
ui = replace(ui, 'import { playbackEpoch,', 'import { createMixPlanner, beginQueueTraversal, completedTrackAction, playbackEpoch,');
ui = replaceRange(ui, '  refreshHomeMix: async () => {', '\n  loadRecommendations:', `  refreshHomeMix: async () => {
    const state = get();
    if (homeMixInFlight) return;
    const profile = profileSession;
    const history = state.userData.recentTracks;
    const artistKey = name => artistProfileKey(name) || normalize(name);
    const names = new Map();
    const artistIds = new Map();
    const artistId = name => {
      const key = artistKey(name);
      if (!key) return 0;
      if (!artistIds.has(key)) {
        const id = artistIds.size + 1;
        artistIds.set(key, id);
        names.set(id, name.trim());
      }
      return artistIds.get(key);
    };
    const genreNames = new Map();
    const artistGenres = new Map();
    const recordingIds = new Map();
    const recordingId = track => {
      const key = playlistTrackIdentity(track);
      if (!recordingIds.has(key)) recordingIds.set(key, recordingIds.size + 1);
      return recordingIds.get(key);
    };
    const signals = [
      ...history.slice(0, 30).map((track, index) => [artistId(track.artist), 0, 0, 2, index]),
      ...state.liked.slice(0, 60).map(track => [artistId(track.artist), 0, 0, 1, 0]),
      ...artistSubscriptions(state).map(artist => [artistId(artist.name), 0, 0, 4, 0])
    ].filter(row => row[0]);
    const seeds = createMixPlanner(signals).tastes(8);
    if (!seeds.length) { set({ homeMix: [], discoveryMixes: [] }); return; }
    homeMixInFlight = true;
    set({ loadingHomeMix: true });
    try {
      const load = mixArtists => api.getRecommendations({ mixArtists }).catch(() => ({ groups: [] }));
      const initial = await load(seeds.map(id => names.get(id)));
      if (profile !== profileSession) return;
      const related = new Map();
      for (const group of initial.groups || []) {
        const seed = artistId(group.name);
        for (const artist of group.artists.slice(0, 3)) {
          const id = artistId(artist.name);
          if (id && !seeds.includes(id) && !related.has(id)) related.set(id, seed);
        }
      }
      const extra = related.size ? await load([...related.keys()].slice(0, 6).map(id => names.get(id))) : { groups: [] };
      if (profile !== profileSession) return;
      const groups = [...(initial.groups || []), ...(extra.groups || [])];
      for (const group of groups) {
        if (!group.genre?.id) continue;
        artistGenres.set(artistId(group.name), group.genre.id);
        genreNames.set(group.genre.id, group.genre.name);
      }
      for (const row of signals) row[1] = artistGenres.get(row[0]) || 0;
      const heard = new Set(history.map(recordingId));
      const justPlayed = new Set(history.slice(0, 8).map(recordingId));
      const rows = [...signals];
      const tracks = Array(rows.length).fill(null);
      const add = (track, liked = false) => {
        if ((!get().config.allowLiveVersions && isLiveTrack(track)) || isRemixOrCover(track)) return;
        const artist = artistId(track.artist);
        if (!artist) return;
        const key = recordingId(track);
        const genre = track.mixGenre?.id || artistGenres.get(artist) || 0;
        const flags = 8 | (liked ? 1 : 0) | (heard.has(key) ? 2 : 0) | (justPlayed.has(key) ? 16 : 0);
        rows.push([artist,genre,key,flags,0,Math.max(0, Math.min(100, Number(track.popularity) || 0)),related.get(artist) || 0]);
        tracks.push(track);
      };
      for (const group of groups) for (const track of group.tracks) add(track);
      for (const track of state.liked.slice(0, 60)) add(track, true);
      for (const track of history.slice(0, 30)) add(track);
      const planner = createMixPlanner(rows);
      const select = (limit, mode, focus) => planner.playlist(limit, mode, focus).map(index => tracks[index]);
      const supermix = select(30, 0);
      const genres = planner.tastes(3, true).map(id => ({
        id: "genre-mix-" + id, name: genreNames.get(id), tracks: select(25, 1, id)
      }));
      const artists = seeds.slice(0, 3).map(id => ({
        id: "artist-mix-" + artistKey(names.get(id)), name: names.get(id), tracks: select(25, 2, id)
      }));
      const discoveryMixes = [
        { id: "supermix", name: tr("Мой супермикс"), tracks: supermix },
        ...genres.filter(mix => mix.tracks.length >= 3),
        ...artists.filter(mix => mix.tracks.length >= 3),
        { id: "archive", name: tr("Архивный микс"), tracks: select(25, 3) }
      ].filter(mix => mix.tracks.length);
      set({ homeMix: supermix.slice(0, 12), discoveryMixes });
      playsSinceMix = 0;
    } finally {
      if (profile === profileSession) { homeMixInFlight = false; set({ loadingHomeMix: false }); }
    }
  },`);
ui = replace(ui, 'function Home({ onNavigate, onOpenArtist, onOpenTrackArtist })', 'function Home({ onNavigate, onOpenArtist, onOpenTrackArtist, onOpenMix })');
ui = replace(ui, 'onClick: () => playMix(mix),', 'onClick: () => onOpenMix(mix),');
ui = replace(ui, '            onNavigate: navigate,\n            onOpenTrackArtist:', `            onNavigate: navigate,
            onOpenMix: mix => {
              useStore.getState().openPlaylist({
                ...mix, id: "artist-queue:discovery-" + mix.id, automaticMix: true,
                cover: mix.tracks.find(track => track.artwork)?.artwork
              });
              navigate("playlist");
            },
            onOpenTrackArtist:`);
const viewStart = ui.indexOf('function PlaylistView(');
const viewEnd = ui.indexOf('\nfunction CompilationView(', viewStart);
if (viewStart < 0 || viewEnd < 0) throw new Error("Missing playlist view");
let view = ui.slice(viewStart, viewEnd);
view = replace(view, '  const playPlaylist =', '  const automaticMix = Boolean(playlist.automaticMix);\n  const readOnly = Boolean(album || automaticMix);\n  const playPlaylist =');
view = view.replace('if (album) layout.current', 'if (readOnly) layout.current')
  .replace('onContextMenu: album ?', 'onContextMenu: readOnly ?')
  .replaceAll('!album && /*', '!readOnly && /*')
  .replace('playlistRow: album ?', 'playlistRow: readOnly ?')
  .replace('onPlay: album ?', 'onPlay: readOnly ?');
ui = ui.slice(0, viewStart) + view + ui.slice(viewEnd);
ui = replaceRange(ui, '  next: async (automatic = false) => {', '\n  previous:', `  next: async (automatic = false) => {
    if (automatic && get().resolving) return;
    const traversal = beginQueueTraversal(get().current, playbackEpoch(true));
    while (traversal.cursor) {
      const state = get();
      const next = nextQueuedTrack({ ...state, current: traversal.cursor }, traversal);
      const action = traversal.plan(next, usesPlaylistRadio(state), playbackEpoch(), state.config.allowLiveVersions);
      if (action === 0) break;
      if (action === 2) {
        const ready = await state.preparePlaylistRadio();
        if (!traversal.settle(null, playbackEpoch(true), playbackEpoch(), get().config.allowLiveVersions, false)) return;
        if (!ready) break;
        continue;
      }
      if (await state.play(next, void 0, true)) return;
      if (!traversal.settle(next, playbackEpoch(true), playbackEpoch(), get().config.allowLiveVersions, !state.shuffle || Boolean(state.playlistId))) return;
    }
    if (automatic || document.querySelector('audio[data-active="true"]')?.ended) set({ playing: false });
  },`);
ui = replaceRange(ui, '  const handleEnded = () => {', '\n  const shell =', `  const handleEnded = () => {
    const state = useStore.getState();
    const repeat = state.playlistId === LIKED_PLAYLIST_ID ? state.likedRepeatMode === "one" : state.repeat;
    switch (completedTrackAction(state.resolving, repeat, Boolean(state.soundCloudRecording), Boolean(audioRef.current))) {
      case 1: void state.next(true); break;
      case 2:
        sendSoundCloudCommand("seekTo", 0);
        sendSoundCloudCommand("play");
        break;
      case 3:
        audioRef.current.currentTime = 0;
        void audioRef.current.play().catch(() => {});
        break;
    }
  };`);
fs.writeFileSync(renderer, ui);
