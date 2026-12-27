"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { PassThrough, Readable } = require("node:stream");
const vm = require("node:vm");
const { waitForAudioBytes } = require("../shared/audio-format.cjs");

const file = process.argv[2] || require("node:path").join(__dirname, "../runtime/out/main/index.js");
const code = readFileSync(file, "utf8");
const start = code.indexOf("async function openAudioResponse(");
const end = code.indexOf("\n}", start);
assert.ok(start >= 0 && end > start);
const makeAudio = () => Object.assign(new PassThrough(), { statusCode:206, headers:{ "content-type":"audio/mpeg" } });
let primary;
let backups = 0;
const openPrimary = async (_target, _range, signal) => {
  primary = makeAudio();
  signal.addEventListener("abort", () => primary.destroy(), { once:true });
  return primary;
};
const openBackup = async () => {
  backups++;
  const stream = makeAudio();
  stream.end("first audio block");
  return stream;
};
const verifyMedia = (_, type) => type === "audio/mpeg";
const context = {
  AbortSignal, AbortController, Headers, URL, setTimeout, clearTimeout, waitForAudioBytes,
  audioTransportHedge:() => 0,
  isAudioResponse:verifyMedia, playableMedia:verifyMedia,
  openNodeAudioResponse:openPrimary, openChromiumAudioResponse:openBackup,
  USER_AGENT$1:"fixture", require$$0$2:{ Readable },
  fetch:async () => ({ body:Readable.toWeb(await openBackup()), status:206, headers:new Headers({ "content-type":"audio/mpeg" }) })
};
if(code.includes("const preferNode = Boolean(range")) {
  context.openChromiumAudioResponse = openPrimary;
  context.openNodeAudioResponse = (t,r,s) => r==="bytes=0-" ? openBackup() : openPrimary(t,r,s);
}
vm.runInNewContext(code.slice(start, end + 2) + "\nthis.open = openAudioResponse;", context);

(async () => {
  const target = { url:"https://fixture.invalid/audio" };
  const source = await context.open(target, "bytes=0-", AbortSignal.timeout(2000), true);
  assert.equal(backups, 1);
  assert.equal(primary.destroyed, true);
  assert.equal(source.read().toString(), "first audio block");
  const seek = await context.open(target, "bytes=4096-", AbortSignal.timeout(2000));
  assert.equal(seek, primary);
  assert.equal(backups, 1);
  seek.destroy();
  if (code.includes("const preferNode = requireAudioBytes")) {
    context.openNodeAudioResponse = openBackup;
    context.openChromiumAudioResponse = () => {throw Error("Unexpected fallback")};
    const quick = await context.open(target, "bytes=0-", AbortSignal.timeout(2000), true);
    assert.equal(quick.read().toString(), "first audio block");
    assert.equal(backups, 2);
  }
  console.log("The startup request picks the connection with playable bytes. A normal range request can use the available headers immediately.");
})().catch(error => { console.error(error); process.exitCode = 1; });
