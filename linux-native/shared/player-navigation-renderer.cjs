"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let source = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");

function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Player navigation anchor missing: " + before);
  source = source.replace(before, after);
}

replace('pickShuffledQueueTrack, queueRemovalCursor }', 'pickShuffledQueueTrack, queueRemovalCursor, previousTrackIndex }');
replace(`    const previousIndex = (index < 0 ? removedTrackPosition(state, current) ?? index : index) - 1;
    const track = results[previousIndex] ?? (state.playlistId && !repeatsQueue(state) ? results[0] : results[results.length - 1]);`,
  `    const removed = index < 0 ? removedTrackPosition(state, current) ?? -1 : -1;
    const previousIndex = previousTrackIndex(results.length, index, removed, !state.playlistId || repeatsQueue(state));
    const track = results[previousIndex];`);
replace('className: "player-cover", src: current.artwork, alt: "" })', 'className: "player-cover", src: current.artwork, alt: "" }, current.id)');
replace('className: "player-title", children: current?.title || tr("Ничего не играет") })',
  'className: "player-title", children: current?.title || tr("Ничего не играет") }, current?.id)');
fs.writeFileSync(file, source);
