"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const { once } = require("node:events");
const { firstResponsiveFormat, selectAudioFormats } = require("../shared/audio-format.cjs");

(async () => {
  const server = http.createServer((request, response) => {
    const route = request.url;
    const delay = route === "/slow" ? 650 : 0;
    const timer = setTimeout(() => {
      response.writeHead(route === "/unavailable" ? 503 : 206, { "Content-Type": "audio/mp4" });
      response.end("fixture");
    }, delay);
    response.on("close", () => clearTimeout(timer));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${server.address().port}`;
  async function open(format, signal) {
    const response = await fetch(origin + format.url, { signal });
    await response.arrayBuffer();
    if (!response.ok) throw new Error("Format unavailable");
    return format.url;
  }
  const format = (url, mimeType = "audio/webm") => ({ url, mimeType });
  const discard = () => {};
  try {
    const start = performance.now();
    assert.equal(await open(format("/slow")), "/slow");
    const singleTime = performance.now() - start;
    const beforeRace = performance.now();
    const formats = selectAudioFormats([format("/slow"), format("/alternate", "audio/mp4")], "audio/webm");
    assert.equal(await firstResponsiveFormat(formats, open, discard), "/alternate");
    const raceTime = performance.now() - beforeRace;
    // The no-fallback branch tests an already ready primary, independent of CI network scheduling.
    const startedFormats = [];
    const ready = async item => {
      startedFormats.push(item.url);
      return item.url;
    };
    assert.equal(await firstResponsiveFormat([format("/first"), format("/alternate")], ready, discard), "/first");
    assert.deepEqual(startedFormats, ["/first"]);
    assert.equal(await firstResponsiveFormat([format("/unavailable"), format("/alternate")], open, discard), "/alternate");
    await assert.rejects(firstResponsiveFormat([format("/slow")], open, discard, AbortSignal.abort()));
    console.log(`Audio format fixture: ${Math.round(singleTime)} ms with one format, ${Math.round(raceTime)} ms with an alternate.`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
