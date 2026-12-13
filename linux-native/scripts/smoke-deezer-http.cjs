"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const binary = path.resolve(process.argv[2]);
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "youtify-deezer-test-"));
const curl = `#!/usr/bin/env node
const config = require("node:fs").readFileSync(0, "utf8");
const url = new URL(/^url = "([^"]+)"$/m.exec(config)[1]);
if (url.origin !== "https://api.deezer.com") throw Error("Invalid origin");
const artist = { id: 4, name: "M&N" };
const track = { id: 7, title: "A Song", artist, album: { id: 2 }, preview: "https://example.test/a.mp3", duration: 170 };
let result;
switch (url.pathname) {
  case "/search": {
    if (url.searchParams.get("q") !== "A Song & M/N" || url.searchParams.get("index") !== "20") throw Error("Search input");
    result = { data: [track] }; break;
  }
  case "/search/artist": result = { data: [artist] }; break;
  case "/artist/4/top": result = { data: [track, track] }; break;
  case "/artist/4/related": result = { data: [{ id: 1, name: "The Other" }, { id: 2, name: "Other" }] }; break;
  case "/album/2": result = { genres: { data: [{ id: 27, name: "Rock" }] } }; break;
  case "/genre/152/artists": result = { data: [artist] }; break;
  default: process.exit(1);
}
process.stdout.write("HTTP/1.1 200 Fixture\\r\\n\\r\\n" + JSON.stringify(result));
`;
try {
  fs.writeFileSync(path.join(directory, "curl"), curl, { mode: 0o700 });
  const env = { ...process.env, PATH: directory + path.delimiter + process.env.PATH };
  function run(mode, input) {
    const result = spawnSync(binary, ["--deezer-catalog", mode], {
      input: JSON.stringify(input), encoding: "utf8", timeout: 15000, env
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  }
  assert.equal(run("search-tracks", { query: "A Song & M/N", index: 20, limit: 15 })[0].durationMs, 170000);
  assert.equal(run("search-artists", { query: "M&N" })[0].id, "dza:4");
  const mixes = run("recommendations", { mixArtists: ["M&N", "M&N"] });
  assert.equal(mixes.groups.length, 1);
  assert.equal(mixes.tracks.length, 1);
  assert.equal(mixes.artists.length, 1);
  assert.equal(mixes.tracks[0].mixGenre.name, "Rock");
  assert.equal(run("recommendations", "rock").groups[0].name, "M&N");
  assert.deepEqual(run("recommendations", "invalid"), { artists: [], tracks: [] });
  console.log("Native Deezer search, pagination, artist recommendations, album genres, and deduplication verified.");
} finally {
  fs.rmSync(directory, { recursive: true, force: true });
}
