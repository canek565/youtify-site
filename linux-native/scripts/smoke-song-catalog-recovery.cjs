"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(process.argv[2], "utf8");
const start = source.indexOf("async function searchYouTube(query");
const end = source.indexOf("async function searchYouTubeCatalog(query)", start);
assert.ok(start >= 0 && end > start);
const artTrack = { youtubeId: "studio", musicVideoType: "MUSIC_VIDEO_TYPE_ATV" };
const video = { youtubeId: "video", musicVideoType: "MUSIC_VIDEO_TYPE_OMV" };
const calls = [];
const lookup = vm.runInNewContext(source.slice(start, end) + "\nsearchYouTube", {
  pendingYouTubeSearches: new Map(), recentYouTubeSearches: new Map(),
  youtubeSearchCache: new Map(), youtubeSearchPending: new Map(),
  findPublishedRecording: () => null,
  searchYouTubeMusic: async (query, songsOnly) => {
    calls.push([query, songsOnly]);
    if (!songsOnly) return [video, artTrack];
    if (query === "error") throw new Error("Catalog temporarily unavailable");
    return query === "empty" ? [] : [artTrack];
  }
});
(async () => {
  for (const query of ["empty", "error", "ok"]) {
    assert.equal(JSON.stringify(await lookup(query, false, true)), JSON.stringify([artTrack]));
  }
  assert.deepEqual(calls, [["empty", true], ["empty", undefined], ["error", true], ["error", undefined], ["ok", true]]);
  console.log("Song catalog fallback verified for empty and failed responses.");
})().catch(error => { console.error(error); process.exitCode = 1; });
