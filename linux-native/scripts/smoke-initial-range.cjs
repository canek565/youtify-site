"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { Readable } = require("node:stream");
const { preparedAudioAction, preparedAudioPrefix } = require(path.resolve(process.argv[2]));

function response(statusCode, headers) {
  return Object.assign(Readable.from([Buffer.from("abc"), Buffer.from("defghi")]), { statusCode, headers });
}

(async () => {
  const ready = response(206, { "content-range": "bytes 0-8/12", "content-length": "9" });
  assert.equal(preparedAudioAction(ready, "bytes=0-4"), 3);
  assert.equal(preparedAudioAction(ready, "bytes=0-8"), 1);
  assert.equal(preparedAudioAction(ready, "bytes=0-9"), 0);
  assert.equal(preparedAudioAction(ready, "bytes=2-4"), 0);
  assert.equal(preparedAudioAction(ready, undefined), 0);
  const head = preparedAudioPrefix(ready, "bytes=0-4", true);
  assert.equal(head.headers["content-length"], "5");
  assert.equal(ready.readableEnded, false);
  const result = preparedAudioPrefix(ready, "bytes=0-4");
  const parts = [];
  for await (const chunk of result) parts.push(chunk);
  assert.equal(result.headers["content-range"], "bytes 0-4/12");
  assert.equal(result.statusCode, 206);
  assert.equal(Buffer.concat(parts).toString(), "abcde");
  assert.equal(ready.destroyed, true);
  const full = response(200, { "content-length": "9" });
  assert.equal(preparedAudioAction(full, "bytes=0-8"), 3);
  assert.equal(preparedAudioAction(full, "bytes=0-10"), 0);
  assert.equal(preparedAudioAction(full, "bytes=0-"), 1);
  assert.equal(preparedAudioAction(full), 1);
  full.destroy();
  console.log("Prepared audio serves a bounded initial read without another upstream request");
})().catch(error => { console.error(error); process.exitCode = 1; });

const engine = require(path.join(path.dirname(path.resolve(process.argv[2])), "track-engine.cjs"));
function encode(text) {
  const bytes = Buffer.from(text);
  const ptr = engine.media_buffer(bytes.length);
  new Uint8Array(engine.memory.buffer,ptr,bytes.length).set(bytes);
}
for(const bad of ["bytes=-","bytes=9-2","bytes=0-9007199254740992","bytes=0-2,4-6"]) {
  encode(bad);
  assert.equal(engine.media_delay(1),0);
}
for(const value of ["cookie:abc","Origin:x\r\nCookie:x"]) {
  encode(value);
  assert.equal(engine.media_header_allowed(),0);
}
encode("User-Agent:player");
assert.equal(engine.media_header_allowed(),1);
for(const content of ["bytes 0-5/10","bytes 1-5/10","bytes 0-4/*"]) {
  encode(["bytes=0-3",content,"5"].join("\0"));
  assert.equal(engine.media_reuse(206),0);
}
