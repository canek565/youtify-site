"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const readline = require("node:readline");
const root = path.resolve(__dirname, "..");
const data = fs.mkdtempSync(path.join(os.tmpdir(), "youtify-native-test-"));
const child = spawn(process.execPath, [path.join(root, "runtime", "desktop.cjs")], {
  env: { ...process.env, YOUTIFY_DATA_DIR: data },
  stdio: ["pipe", "pipe", "inherit"]
});
const lines = readline.createInterface({ input: child.stdout });
const pending = new Map();
let callId = 0;
function send(message) { child.stdin.write(JSON.stringify(message) + "\n"); }
function invoke(name, ...args) {
  const id = ++callId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    send({ type:"invoke", id, name, args });
  });
}
lines.on("line", line => {
  const message = JSON.parse(line);
  if (message.type === "host") {
    const result = message.name === "setZoom" ? null : { canceled: true, filePaths: [] };
    send({ type:"hostReply", id:message.id, value:result });
  } else if (message.type === "reply") {
    const request = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) request?.reject(new Error(message.error));
    else request?.resolve(message.value);
  }
});
const timeout = setTimeout(() => { child.kill(); process.exitCode = 1; }, 60000);
(async () => {
  assert.match(await invoke("app:version"), /^0\.6\.3\.1$/);
  await invoke("view:zoom", 115);
  assert.equal(await invoke("accounts:pick"), 0);
  await assert.rejects(invoke("invalid:call"), /Unknown Youtify operation/);
  const results = await invoke("search:songs", "Oliver Tree Superhero");
  const track = results.find(item => item.title === "Superhero" && item.artist === "Oliver Tree");
  assert.ok(track?.youtubeId, "Official track appears in search");
  const started = performance.now();
  const stream = await invoke("youtube:stream", track.youtubeId, { catalog: track, expected: track });
  assert.ok(stream, "Studio audio stream available");
  const response = await fetch(stream, { headers:{Range:"bytes=0-"}, signal:AbortSignal.timeout(10000) });
  assert.ok([200,206].includes(response.status), "Playable HTTP range");
  assert.match(response.headers.get("content-type"), /^(audio\/|application\/octet-stream)/);
  const reader = response.body.getReader();
  assert.ok((await reader.read()).value?.byteLength, "Audio bytes received");
  await reader.cancel();
  console.log("Native Node bridge passed search, profile dialog, zoom and first audio bytes in " + Math.round(performance.now() - started) + " ms.");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => {
  clearTimeout(timeout);
  child.stdin.end();
  child.once("exit", () => fs.rmSync(data, { recursive:true, force:true }));
});
