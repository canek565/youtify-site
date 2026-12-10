"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let source = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");

function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Queue recovery anchor missing: " + before);
  source = source.replace(before, after);
}

replace('buildPlaybackQueue, sortByNumericRank }', 'buildPlaybackQueue, sortByNumericRank, pickShuffledQueueTrack, queueRemovalCursor }');
replace(`  if (index >= 0 && state.current?.id === trackId) {
    changes.playlistRemovalCursor = { playlistId: state.playlistId, trackId, index };
  } else if (index >= 0 && cursor?.playlistId === state.playlistId && cursor.trackId === state.current?.id && index < cursor.index) {
    changes.playlistRemovalCursor = { ...cursor, index: cursor.index - 1 };
  }`, `  const removingCurrent = state.current?.id === trackId;
  const previous = cursor && cursor.playlistId === state.playlistId && cursor.trackId === state.current?.id ? cursor.index : -1;
  const nextCursor = queueRemovalCursor(index, removingCurrent, previous);
  if (nextCursor >= 0) {
    changes.playlistRemovalCursor = removingCurrent
      ? { playlistId: state.playlistId, trackId, index: nextCursor }
      : { ...cursor, index: nextCursor };
  }`);
replace(`    const candidates = tracks.filter(track => track.id !== current.id && !tried?.has(track.id));
    if (candidates.length) {
      if (shuffledNext?.queue === results && shuffledNext.currentId === current.id && shuffledNext.allowLive === config.allowLiveVersions &&
          !tried?.has(shuffledNext.track.id)) {
        return shuffledNext.track;
      }
      const track = candidates[Math.floor(Math.random() * candidates.length)];`, `    const cached = shuffledNext?.queue === results && shuffledNext.currentId === current.id &&
      shuffledNext.allowLive === config.allowLiveVersions && !tried?.has(shuffledNext.track.id) ? shuffledNext.track : null;
    const track = pickShuffledQueueTrack(tracks, current.id, tried, cached);
    if (track) {`);
fs.writeFileSync(file, source);
