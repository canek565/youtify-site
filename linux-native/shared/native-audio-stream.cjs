"use strict";

const { spawn } = require("node:child_process");
const { Readable } = require("node:stream");
const path = require("node:path");
const engine = require("./track-engine.cjs");

const linuxArchitecture = { x64: "x86_64", arm64: "aarch64" }[process.arch];
const helper = process.platform === "win32" ? path.join(__dirname, "youtify-audio-stream.exe") :
  linuxArchitecture && path.join(__dirname, "..", "..", "youtify-linux-" + linuxArchitecture);
const MAX_HEADERS = 32 * 1024;

function mediaInput(text) {
  const bytes=Buffer.byteLength(text);
  if(bytes>MAX_HEADERS)return false;
  const pointer=engine.media_buffer(bytes);
  if(!pointer)return false;
  Buffer.from(engine.memory.buffer,pointer,bytes).write(text);
  return true;
}
function mediaDelay(range){
  return mediaInput(range || "") ? engine.media_delay(process.platform==="win32") : 0;
}
function openNativeAudio(target, range, signal) {
  if (!helper) return Promise.reject(new Error("Native audio stream unavailable"));
  signal?.throwIfAborted();
  const url = new URL(target.url);
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("Invalid media URL");
  const fields = Object.entries(target.headers || {}).filter(([key,value]) =>
    typeof value==="string" && !key.includes(":") &&
    mediaInput(key+":"+value) && engine.media_header_allowed());
  if(range){
    if(!mediaDelay(range))throw new Error("Unsupported audio byte range");
    fields.push(["Range",range]);
  }
  const request = [url.href, ...fields.map(([name, value]) => name + ": " + value), "", ""].join("\n");
  if (Buffer.byteLength(request) > MAX_HEADERS) throw new Error("Audio request headers too long");
  return new Promise((resolve, reject) => {
    const args = process.platform === "linux" ? ["--audio-stream"] : [];
    const child = spawn(helper, args, { stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
    const body = child.stdout;
    let pending = Buffer.alloc(0);
    let stopping = false;
    function stop() {
      if (stopping) return;
      stopping = true;
      child.stdin.end();
      const timeout = setTimeout(() => { if (child.exitCode === null && child.signalCode === null) child.kill(); }, 1000);
      timeout.unref();
      child.once("exit", () => clearTimeout(timeout));
    }
    function abort() {
      stop();
      body.destroy(signal.reason);
    }
    function cleanHeaders() {
      body.off("readable", readHeaders);
      body.off("error", fail);
      body.off("end", noResponse);
      child.off("exit", checkExit);
    }
    function fail(error) {
      cleanHeaders();
      stop();
      body.destroy();
      reject(error);
    }
    function noResponse() {
      fail(new Error("Native audio response unavailable"));
    }
    function checkExit(code) {
      // A short valid stream can exit while its final bytes are still in the pipe.
      if (code !== 0 && !body.readableLength) noResponse();
    }
    function readHeaders() {
      let chunk;
      while ((chunk = body.read()) !== null) {
        pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
        const split = pending.indexOf("\n\n");
        if (split < 0) {
          if (pending.length > MAX_HEADERS) fail(new Error("Native audio headers too long"));
          continue;
        }
        if (split > MAX_HEADERS) return fail(new Error("Native audio headers too long"));
        const [status, ...lines] = pending.subarray(0, split).toString("utf8").split("\n");
        if (status !== "200" && status !== "206") return noResponse();
        body.statusCode = Number(status);
        body.headers = Object.fromEntries(lines.map(line => {
          const colon = line.indexOf(":");
          return [line.slice(0, colon), line.slice(colon + 1).trim()];
        }));
        cleanHeaders();
        body.unshift(pending.subarray(split + 2));
        pending = null;
        resolve(body);
        return;
      }
    }
    body.on("error", () => {});
    body.on("readable", readHeaders);
    body.once("error", fail);
    body.once("end", noResponse);
    body.once("close", () => { stop(); signal?.removeEventListener("abort", abort); });
    child.once("error", fail);
    child.once("exit", checkExit);
    child.stdin.on("error", () => {});
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) abort();
    else child.stdin.write(request);
  });
}

function preparedAudioAction(response, range) {
  if (!response || response.destroyed || response.readableEnded) return 0;
  const headers=response.headers;
  const fields=[range||"",headers["content-range"]||"",headers["content-length"]||""];
  if(fields.some(field=>typeof field!=="string" || field.includes("\0")))return 0;
  return mediaInput(fields.join("\0")) ? engine.media_reuse(response.statusCode) : 0;
}

function preparedAudioPrefix(response, range, head = false) {
  const length=mediaInput(range) && engine.media_prefix_size();
  if(!length)throw new Error("Invalid audio prefix");
  const last=length-1;
  const total=response.headers["content-range"]?.split("/")[1] ?? response.headers["content-length"];
  async function* prefix() {
    let remaining = length;
    for await (const chunk of response) {
      const take = Math.min(chunk.length, remaining);
      yield chunk.subarray(0, take);
      remaining -= take;
      if (!remaining) return;
    }
  }
  const stream = head ? Readable.from([]) : Readable.from(prefix(), { objectMode: false });
  if (!head) stream.once("close", () => response.destroy());
  return Object.assign(stream, {
    statusCode: 206,
    headers: {
      ...response.headers, "content-range": `bytes 0-${last}/${total}`, "content-length": String(length)
    }
  });
}

function audioTransportHedge(range) {
  return mediaDelay(range) || 150;
}
module.exports = { openNativeAudio, preparedAudioAction, preparedAudioPrefix, audioTransportHedge };

