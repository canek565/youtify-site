"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const binary = path.resolve(process.argv[2]);
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "youtify-spotify-test-"));
const curl = `#!/usr/bin/env node
const config = require("node:fs").readFileSync(0, "utf8");
const url = new URL(/^url = "([^"]+)"$/m.exec(config)[1]);
const send = (status, data) => process.stdout.write("HTTP/1.1 " + status + " Fixture\\r\\n\\r\\n" + JSON.stringify(data));
if (url.origin === "https://accounts.spotify.com" && url.pathname === "/api/token") {
  if (!config.includes('Authorization: Basic YWJjOngx') || !config.includes('data = "grant_type=client_credentials"')) send(401, {});
  else send(200, { access_token: "fresh", expires_in: 3600 });
} else if (url.origin === "https://api.spotify.com" && url.pathname === "/v1/search") {
  const q = url.searchParams.get("q");
  if (!config.includes("Authorization: Bearer fresh")) send(401, {});
  else if (q === "limited") send(429, {});
  else if (q === "premium") send(403, { message: "Premium required" });
  else if (q === "Imagine & Nirvana" && (url.searchParams.get("offset") !== "30" || url.searchParams.get("market") !== "DE")) send(400, {});
  else send(200, { tracks: { items: [{ id: "abc", name: "Imagine", artists: [{ name: "Artist" }] }], next: "next" } });
} else send(404, {});
`;
try {
  fs.writeFileSync(path.join(directory, "curl"), curl, { mode: 0o700 });
  const env = { ...process.env, PATH: directory + path.delimiter + process.env.PATH };
  const config = { spotifyEnabled: true, spotifyClientId: "abc", spotifyClientSecret: "x1" };
  function run(input) {
    const result = spawnSync(binary, ["--spotify-catalog"], {
      input: JSON.stringify({ mode: "search", query: "Imagine & Nirvana", offset: 30, market: "DE", config, ...input }),
      encoding: "utf8", timeout: 15000, env
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  }
  const stale = { value: "stale", expiresAt: Date.now() + 3600000 };
  const value = run({ cachedToken: stale });
  assert.equal(value.token.value, "fresh");
  assert.equal(value.result.tracks[0].id, "sp:abc");
  assert.equal(value.result.nextOffset, 40);
  assert.match(run({ query: "premium" }).error, /Premium/);
  assert.match(run({ query: "limited" }).error, /Spotify/);
  assert.match(run({ config: { ...config, spotifyClientSecret: "invalid" } }).error, /Client ID/);
  assert.equal(run({ mode: "test" }).token, null);
  assert.equal(run({ config: { spotifyEnabled: false } }).token, null);
  console.log("Spotify token request, 401 refresh, market, pagination and API errors verified.");
} finally {
  fs.rmSync(directory, { recursive: true, force: true });
}
