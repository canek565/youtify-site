"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const https = require("node:https");
const path = require("node:path");
const { once } = require("node:events");

const [stagedAdapter, key, cert] = process.argv.slice(2);
process.env.CURL_CA_BUNDLE = cert;
const { openNativeAudio } = require(path.resolve(stagedAdapter));
const expected = Buffer.from("native audio test bytes");
let opened;
const upstreamOpened = new Promise(resolve => { opened = resolve; });
let closed;
const upstreamClosed = new Promise(resolve => { closed = resolve; });
const server = https.createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (req, res) => {
  if (req.url === "/wait") {
    res.on("close", closed);
    opened();
    return;
  }
  const html = req.url === "/html";
  const wrongRange = req.url === "/bad-range";
  res.writeHead(206, {
    "Content-Type": html ? "text/html" : "audio/mpeg",
    "Content-Range": `bytes ${wrongRange ? 0 : 4}-${expected.length + 3}/1000`,
    "Content-Length": expected.length,
  });
  res.end(expected);
});

async function verify() {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "https://127.0.0.1:" + server.address().port;
  const open = (url, signal = AbortSignal.timeout(5000)) => openNativeAudio({ url: origin + url }, "bytes=4-", signal);
  const stream = await open("/audio");
  assert.equal(stream.statusCode, 206);
  assert.equal(stream.headers["content-type"], "audio/mpeg");
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  assert.deepEqual(Buffer.concat(chunks), expected);
  await assert.rejects(open("/html"));
  await assert.rejects(open("/bad-range"));
  const controller = new AbortController();
  const pending = assert.rejects(open("/wait", controller.signal));
  await upstreamOpened;
  controller.abort();
  await pending;
  await upstreamClosed;
  console.log("Rust HTTPS transport verified byte ranges, exact response bytes, type checking and cancellation.");
}

const timer = setTimeout(() => { console.error("Native transport test timed out"); process.exit(1); }, 12000);
verify().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  clearTimeout(timer);
  server.closeAllConnections();
  server.close();
});
