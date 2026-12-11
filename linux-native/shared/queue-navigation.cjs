"use strict";

const fs = require("node:fs");
const bundle = process.argv[2];
let source = fs.readFileSync(bundle, "utf8").replaceAll("\r\n", "\n");
function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Missing queue anchor " + before);
  source = source.replace(before, after);
}
replace("import { groupReleaseTracks,", "import { queueMode, locateQueuePair, locateQueueStep, locateQueueRemoval, groupReleaseTracks,");
source = source.replace(", nextTrackIndex,", ",").replace(", queueRemovalCursor, previousTrackIndex,", ",");
replace('  return state.playlistId && state.playlistId !== LIKED_PLAYLIST_ID &&\n    !isArtistQueue(state.playlistId) && !state.repeatPlaylist;',
  '  return (queueMode(state.playlistId, state.repeatPlaylist, state.likedRepeatMode) & 1) !== 0;');
replace('  return state.playlistId === LIKED_PLAYLIST_ID ? state.likedRepeatMode === "all" : !isArtistQueue(state.playlistId) && state.repeatPlaylist;',
  '  return (queueMode(state.playlistId, state.repeatPlaylist, state.likedRepeatMode) & 2) !== 0;');
replace('  const from = tracks.findIndex(track => track.id === fromId);\n  const target = tracks.findIndex(track => track.id === targetId);',
  '  const [from, target] = locateQueuePair(tracks, fromId, targetId);');
replace('  const index = queue.findIndex(track => track.id === trackId);\n  const cursor = state.playlistRemovalCursor;',
  '  const cursor = state.playlistRemovalCursor;');
replace('  const nextCursor = queueRemovalCursor(index, removingCurrent, previous);',
  '  const replaceShuffleStart = state.playlistShuffleStartId === trackId;\n' +
  '  const remainingIds = replaceShuffleStart ? new Set(remaining.map(track => track.id)) : null;\n' +
  '  const [nextCursor, shuffleStart] = locateQueueRemoval(queue, trackId, removingCurrent, previous, remainingIds);');
replace('  if (state.playlistShuffleStartId === trackId) {\n    const ids = new Set(remaining.map(track => track.id));\n    changes.playlistShuffleStartId = queue.find(track => ids.has(track.id))?.id ?? null;\n  }',
  '  if (replaceShuffleStart) changes.playlistShuffleStartId = queue[shuffleStart]?.id ?? null;');
replace('  const index = tracks.findIndex((track) => track.id === current.id);\n  const removed = index < 0 ? removedTrackPosition(state, current) ?? 0 : 0;\n  const next = nextTrackIndex(tracks.length, index, removed, !playlistId || repeatsQueue(state));',
  '  const removed = removedTrackPosition(state, current) ?? 0;\n  const next = locateQueueStep(tracks, current.id, removed, repeatsQueue(state));');
replace('    const index = results.findIndex((track) => track.id === current.id);\n    const removed = index < 0 ? removedTrackPosition(state, current) ?? -1 : -1;\n    const previousIndex = previousTrackIndex(results.length, index, removed, !state.playlistId || repeatsQueue(state));',
  '    const removed = removedTrackPosition(state, current) ?? -1;\n    const previousIndex = locateQueueStep(results, current.id, removed, repeatsQueue(state), true);');
fs.writeFileSync(bundle, source);
