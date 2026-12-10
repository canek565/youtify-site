"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let source = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");

function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Playback queue migration anchor missing: " + before);
  source = source.replace(before, after);
}

replace('restoreCollectionOrder, collectionDuration }', 'restoreCollectionOrder, collectionDuration, buildPlaybackQueue }');
const windowsQueue = '  const tracks = !state.playlistId ? state.results : !usesPlaylistRadio(state) ? ordered : [...ordered, ...state.playlistRadio];\n' +
  '  return tracks.some(track => track.platform === "spotify") ? tracks.filter(track => track.platform !== "spotify") : tracks;';
const linuxQueue = '  return !state.playlistId ? state.results : !usesPlaylistRadio(state) ? ordered : [...ordered, ...state.playlistRadio];';
const skipSpotify = source.includes(windowsQueue);
replace(`function playbackQueue(state) {
  const start = state.shuffle && state.playlistShuffleStartId
    ? state.playlistTracks.findIndex(track => track.id === state.playlistShuffleStartId) : 0;
  const ordered = start > 0 ? [...state.playlistTracks.slice(start), ...state.playlistTracks.slice(0, start)] : state.playlistTracks;
${skipSpotify ? windowsQueue : linuxQueue}
}`, `function playbackQueue(state) {
  if (!state.playlistId) return buildPlaybackQueue(state.results, 0, null, ${skipSpotify});
  const start = state.shuffle && state.playlistShuffleStartId
    ? state.playlistTracks.findIndex(track => track.id === state.playlistShuffleStartId) : 0;
  return buildPlaybackQueue(state.playlistTracks, start, usesPlaylistRadio(state) ? state.playlistRadio : null, ${skipSpotify});
}`);
fs.writeFileSync(file, source);
