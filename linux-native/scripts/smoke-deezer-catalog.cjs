"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const binary = path.resolve(process.argv[2]);
const artist = { id: 7, name: "Грибы", picture_medium: "https://example.test/artist.jpg", nb_fan: "1234" };
const track = { id: 21, title: "Тает лёд", artist, album: { title: "Трек", cover_big: "https://example.test/album.jpg" }, duration: 210 };

function run(mode, rows) {
  const result = spawnSync(binary, ["--deezer-catalog", mode], {
    input: JSON.stringify(rows), encoding: "utf8", windowsHide: true
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

assert.deepEqual(run("artists", [artist, null, { id: 1 }]), [{
  id: "dza:7", name: "Грибы", artwork: artist.picture_medium,
  popularity: 1234, trackIds: [], externalUrl: "https://www.deezer.com/artist/7"
}]);
assert.equal(run("related", [artist])[0].artwork, "");
assert.deepEqual(run("tracks", [track, { id: 9, title: "Missing artist" }]), [{
  id: "dz:21", platform: "deezer", title: track.title, artist: artist.name,
  album: track.album.title, artwork: track.album.cover_big, artistArtwork: artist.picture_medium,
  durationMs: 210000, externalUrl: "https://www.deezer.com/track/21", popularity: 50
}]);
assert.deepEqual(run("top", [track]), []);
const previewUrl = "https://example.test/preview.mp3";
assert.equal(run("top", [{ ...track, preview: previewUrl }])[0].previewUrl, previewUrl);
assert.deepEqual(run("tracks", []), []);
console.log("Deezer artist, related artist, track and recommendation mapping verified.");

const webRows=run("site-rows",[track,{...track,id:22,preview:"https://example.test/a.mp3"}]);
assert.equal(webRows[0].title,track.title);
assert.equal(webRows[1].url,"https://example.test/a.mp3");
assert.notEqual(webRows[0].c1,webRows[1].c1);
