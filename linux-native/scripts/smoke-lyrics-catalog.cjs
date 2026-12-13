"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const binary = path.resolve(process.argv[2]);
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "youtify-lyrics-test-"));
const mock = `#!/usr/bin/env node
const config = require("node:fs").readFileSync(0, "utf8");
if (!config.includes("Lrclib-Client: Youtify/")) process.exit(1);
const url = new URL(/^url = "([^"]+)"$/m.exec(config)[1]);
if (url.origin !== "https://lrclib.net" || url.pathname !== "/api/search") process.exit(1);
const send = (status, data, extra = "") => process.stdout.write("HTTP/1.1 " + status + " Fixture\\r\\n" + extra + "\\r\\n" + JSON.stringify(data));
if (url.searchParams.get("track_name") === "A & B" && url.searchParams.get("artist_name") === "Тест") {
  send(200, [{ trackName: "A & B", syncedLyrics: "[00:02.00]Fixture" }]);
} else if (url.searchParams.get("q") === "limited") send(429, {}, "Retry-After: 17\\r\\n");
else if (url.searchParams.get("q") === "bad shape") send(200, {});
else send(404, {});
`;
try {
  fs.writeFileSync(path.join(directory, "curl"), mock, { mode: 0o700 });
  const env = { ...process.env, PATH: directory + path.delimiter + process.env.PATH };
  function run(input) {
    const result = spawnSync(binary, ["--lyrics-catalog"], { input: JSON.stringify(input), encoding: "utf8", env, timeout: 6000 });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  }
  assert.equal(run({ track_name: "A & B", artist_name: "Тест" }).records[0].trackName, "A & B");
  assert.deepEqual(run({ q: "limited" }), { status: "limited", retryAfter: 17 });
  assert.deepEqual(run({ q: "missing" }), { status: "missing", records: [] });
  assert.deepEqual(run({ q: "bad shape" }), { status: "unavailable" });
  console.log("Lyrics search, Unicode query encoding, 404, malformed response and throttling verified.");
} finally {
  fs.rmSync(directory, { recursive: true, force: true });
}
