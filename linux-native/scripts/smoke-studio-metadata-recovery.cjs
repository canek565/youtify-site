"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const [bundle, recording] = process.argv.slice(2);
const api = require(path.resolve(recording));
const source = fs.readFileSync(bundle, "utf8");
const start = source.indexOf("function correctedStudioCandidates(");
const end = source.indexOf("function rankPlaybackCandidates(", start);
assert.ok(start >= 0 && end > start);
const correction = vm.runInNewContext(source.slice(start, end) + "\ncorrectedStudioCandidates", {
  api, isLiveTrack: api.isLiveTrack, trackAlbumName: track => track.album || "",
  normalize: value => value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")
});
const artTrack = (id, title, artist, album, durationMs) => ({
  youtubeId: id, title, artist, album, durationMs, musicVideoType: "MUSIC_VIDEO_TYPE_ATV"
});
const quixotic = artTrack("396q_Yqvdxo", "Quixotic", "M|O|O|N", "Quixotic", 346000);
const kate = artTrack("abcdefghijk", "Running Up That Hill (A Deal With God)", "Kate Bush", "Hounds Of Love", 299000);
const wrongLength = { title: quixotic.title, artist: quixotic.artist, durationMs: 207000 };
const abbreviated = { title: "Running Up That Hill", artist: "Kate Bush" };
const ids = (expected, candidates) => Array.from(correction(expected, candidates), item => item.youtubeId);
assert.deepEqual(ids(wrongLength, [quixotic]), [quixotic.youtubeId]);
assert.deepEqual(ids(abbreviated, [kate]), [kate.youtubeId]);
assert.deepEqual(ids(abbreviated, [{ ...kate, title: "Running Up That Hill (12 Inch Mix)" }]), []);
assert.deepEqual(ids(abbreviated, [{ ...kate, title: "Running Up That Hill (Live at Hammersmith)" }]), []);
assert.deepEqual(ids(abbreviated, [{ ...kate, artist: "Another artist" }]), []);
assert.deepEqual(ids({ ...wrongLength, album: "Another album" }, [quixotic]), []);
assert.deepEqual(ids(wrongLength, [quixotic, { ...quixotic, youtubeId: "another", durationMs: 207000 }]), []);
console.log("Studio metadata recovery preserves song identity and rejects ambiguous recordings.");
