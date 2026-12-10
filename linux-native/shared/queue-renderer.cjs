"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let source = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Queue migration anchor missing: " + before);
  source = source.replace(before, after);
}
replace(
  'loadTrackRanker, rankRecordings, fuzzyTitleScore, rankSearchResults',
  'loadTrackRanker, rankRecordings, fuzzyTitleScore, rankSearchResults, shuffleTrackOrder, moveTrackOrder, nextTrackIndex'
);
const start = source.indexOf("function shuffleTracks(tracks) {");
const end = source.indexOf("function shuffleCollection(tracks) {", start);
if (start < 0 || end <= start) throw new Error("Shuffle routine missing");
source = source.slice(0, start) + "function shuffleTracks(tracks) { return shuffleTrackOrder(tracks); }\n" + source.slice(end);

replace(`  const from = tracks.findIndex(track => track.id === fromId);
  if (fromId === targetId || from < 0 || !tracks.some(track => track.id === targetId)) return tracks;
  const reordered = [...tracks];
  const [track] = reordered.splice(from, 1);
  const target = reordered.findIndex(item => item.id === targetId);
  reordered.splice(target + Number(after), 0, track);
  return reordered;`, `  if (fromId === targetId) return tracks;
  const from = tracks.findIndex(track => track.id === fromId);
  const target = tracks.findIndex(track => track.id === targetId);
  if (from < 0 || target < 0) return tracks;
  return moveTrackOrder(tracks, from, target, after);`);
replace(`  const nextIndex = index < 0 ? removedTrackPosition(state, current) ?? 0 : index + 1;
  return tracks[nextIndex] ?? (!playlistId || repeatsQueue(state) ? tracks[0] : null) ?? null;`,
  `  const removed = index < 0 ? removedTrackPosition(state, current) ?? 0 : 0;
  const next = nextTrackIndex(tracks.length, index, removed, !playlistId || repeatsQueue(state));
  return tracks[next] ?? null;`);
const appStart = source.indexOf("function App() {");
if (appStart < 0) throw new Error("Application root missing");
const beforeApp = source.slice(0, appStart);
source = source.slice(appStart);
replace("  const progress = useStore((state) => state.progress);\n", "");
replace("discordActivity(current, playing, progress * 1e3)", "discordActivity(current, playing, useStore.getState().progress * 1e3)");
fs.writeFileSync(file, beforeApp + source);
if (process.argv[3]) {
  const styles = process.argv[3];
  const css = fs.readFileSync(styles, "utf8").trimEnd();
  fs.writeFileSync(styles, css + `


.library .track-row {
  content-visibility: auto;
  contain-intrinsic-block-size: auto 42px;
}

.library .equalizer span {
  transform-origin: bottom;
  animation-name: library-equalizer;
}
.library .equalizer span:nth-child(1) { --eq-min: 0.571429; }
.library .equalizer span:nth-child(2) { --eq-min: 0.266667; }
.library .equalizer span:nth-child(3) { --eq-min: 0.4; }

@keyframes library-equalizer {
  to { transform: scaleY(var(--eq-min)); }
}
`);
}
