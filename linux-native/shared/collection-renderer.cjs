"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let source = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");

function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Collection migration anchor missing: " + before);
  source = source.replace(before, after);
}

replace('nextTrackIndex, sortTracksByPopularity }', 'nextTrackIndex, sortTracksByPopularity, restoreCollectionOrder, collectionDuration }');
replace(`function collectionOrder(tracks, queue) {
  const remaining = new Map(tracks.map(track => [track.id, track]));
  const ordered = [];
  for (const item of queue) {
    const track = remaining.get(item.id);
    if (!track) continue;
    ordered.push(track);
    remaining.delete(item.id);
  }
  return [...ordered, ...remaining.values()];
}`, 'function collectionOrder(tracks, queue) { return restoreCollectionOrder(tracks, queue); }');
replace(`const durationMs = tracks.reduce((total, track) =>
    total + (Number.isFinite(track.durationMs) && track.durationMs > 0 ? track.durationMs : 0), 0);`,
  'const durationMs = collectionDuration(tracks);');
fs.writeFileSync(file, source);
