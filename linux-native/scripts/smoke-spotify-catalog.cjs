"use strict";
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

function run(offset, next) {
  const result = spawnSync(path.resolve(process.argv[2]), ["--spotify-catalog"], {
    input: JSON.stringify({ offset, page: { next, items: [null, { id: "abc", name: "Song", artists: [{ name: "One" }, { name: "Two" }], album: { name: "Album", images: [{ url: "cover" }] }, duration_ms: 180000, popularity: 42 }] } }),
    encoding: "utf8", windowsHide: true
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

assert.deepEqual(run(990, "next"), { tracks: [{
  id: "sp:abc", platform: "spotify", title: "Song", artist: "One, Two",
  artistNames: ["One", "Two"], album: "Album", artwork: "cover",
  durationMs: 180000, externalUrl: "https://open.spotify.com/track/abc", previewUrl: null, popularity: 42
}], nextOffset: 1000 });
assert.equal(run(1000, "next").nextOffset, null);
assert.equal(run(0, null).nextOffset, null);
console.log("Spotify track mapping and pagination verified.");
