"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { once } = require("node:events");
const { exportMp3 } = require(path.resolve(process.argv[2]));
const bytes = Buffer.from("test mp3 stream");
(async () => {
  const server = http.createServer((request, response) => {
    if (request.url !== "/stream?key=test-audio-0001") return response.writeHead(404).end();
    response.writeHead(200, { "Content-Type": "audio/mpeg", "Content-Length": bytes.length }).end(bytes);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "youtify-download-smoke-"));
  try {
    const options = { title: "Artist - Track", stream: "https://audio.youtify.local/stream?key=test-audio-0001" };
    const dialog = { chooseProfileFolder: async () => dir };
    const original = await exportMp3(dialog, options, server.address().port);
    assert.equal(original.status, "saved");
    assert.deepEqual(await fs.promises.readFile(original.file), bytes);
    const duplicate = await exportMp3(dialog, options, server.address().port);
    assert.equal(duplicate.status, "saved");
    assert.notEqual(original.file, duplicate.file);
    const invalid = await exportMp3({}, { ...options, stream: "https://external.test/stream?key=test-audio-0001" }, server.address().port);
    assert.equal(invalid.status, "unavailable");
    console.log("Current-track saving uses the local playback stream and avoids overwriting files.");
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true });
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
