"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const net = require("node:net");
const { once } = require("node:events");
const path = require("node:path");
const readline = require("node:readline");
const root = process.env.YOUTIFY_TEST_RELEASE_ROOT
  ? path.resolve(process.env.YOUTIFY_TEST_RELEASE_ROOT) : path.resolve(__dirname, "..");
const data = fs.mkdtempSync(path.join(os.tmpdir(), "youtify-native-test-"));
const child = spawn(process.execPath, [path.join(root, "runtime", "desktop.cjs")], {
  env: { ...process.env, YOUTIFY_DATA_DIR: data, XDG_RUNTIME_DIR: data },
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
const activities = [];
let discord;
let discordClient;
async function checkDiscord() {
  if (process.platform !== "linux") return;
  discord = net.createServer(socket => {
    discordClient = socket;
    let buffer = Buffer.alloc(0);
    function reply(opcode, message) {
      const payload = Buffer.from(JSON.stringify(message));
      const header = Buffer.alloc(8);
      header.writeUInt32LE(opcode, 0);
      header.writeUInt32LE(payload.length, 4);
      socket.write(Buffer.concat([header, payload]));
    }
    socket.on("data", chunk => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 8) {
        const opcode = buffer.readUInt32LE(0);
        const length = buffer.readUInt32LE(4);
        if (buffer.length < length + 8) break;
        const message = JSON.parse(buffer.subarray(8, length + 8));
        buffer = buffer.subarray(length + 8);
        if (opcode === 0) {
          reply(1, { cmd:"DISPATCH", evt:"READY", data:{ user:{id:"42",username:"Smoke test",discriminator:"0"}, config:{} } });
        } else if (opcode === 1 && message.cmd === "SET_ACTIVITY") {
          activities.push(message.args.activity);
          reply(1, { cmd:message.cmd, nonce:message.nonce, data:message.args.activity });
        } else if (opcode === 3) {
          reply(4, message);
        }
      }
    });
  }).listen(path.join(data, "discord-ipc-0"));
  await once(discord, "listening");
  assert.equal((await invoke("discord:connect")).state, "connected");
  const artwork = "https://example.com/cover.png";
  await invoke("discord:activity", { track:{ title:"Superhero",artist:"Oliver Tree",artwork,durationMs:198000 },playing:true,progressMs:0 });
  assert.equal(activities.at(-1)?.details, "Superhero");
  assert.equal(activities.at(-1)?.assets?.large_image, artwork);
  for (const [platform,label] of [["soundcloud","SoundCloud"],["deezer","Deezer"]]) {
    await invoke("discord:activity",{track:{title:"Next",artist:"Artist",platform,durationMs:180000,externalUrl:"https://example.com/song"},playing:true,progressMs:45000});
    const activity=activities.at(-1);
    assert.equal(activity.assets.large_text,label);
    assert.ok(activity.buttons[0].label.includes(label));
    assert.equal(activity.timestamps.end-activity.timestamps.start,180000);
    assert.equal(activity.created_at-activity.timestamps.start,45000);
  }
  await invoke("discord:activity", { track:null,playing:false,progressMs:0 });
  assert.equal(activities.at(-1), undefined);
  await invoke("discord:disconnect");
  console.log("Discord Unix socket verified: connection, track title, cover art and clearing the activity.");
}
const timeout = setTimeout(() => { child.kill(); process.exitCode = 1; }, 60000);
(async () => {
  assert.equal(await invoke("app:version"), process.env.YOUTIFY_TEST_VERSION || require("../tauri.conf.json").version);
  await invoke("view:zoom", 115);
  assert.equal(await invoke("accounts:pick"), 0);
  await assert.rejects(invoke("invalid:call"), /Unknown Youtify operation/);
  await checkDiscord();
  const results = await invoke("search:songs", "Oliver Tree Superhero");
  const track = results.find(item => item.title === "Superhero" && item.artist === "Oliver Tree");
  assert.ok(track?.youtubeId, "Official track appears in search");
  if (process.argv.includes("--catalog-only")) {
    console.log("Native Node bridge verified search, storage dialogs and settings.");
    return;
  }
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
  discordClient?.destroy();
  discord?.close();
  child.stdin.end();
  child.once("exit", () => fs.rmSync(data, { recursive:true, force:true }));
});
