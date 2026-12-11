"use strict";

const { spawn } = require("node:child_process");
const { Readable } = require("node:stream");
const path = require("node:path");
const engine = require("./track-engine.cjs");

const linuxArchitecture = { x64: "x86_64", arm64: "aarch64" }[process.arch];
const helper = process.platform === "win32" ? path.join(__dirname, "youtify-audio-stream.exe") :
  linuxArchitecture && path.join(__dirname, "..", "..", "youtify-linux-" + linuxArchitecture);
const MAX_HEADERS = 32 * 1024;

function openNativeAudio(target, range, signal) {
  if (!helper) return Promise.reject(new Error("Native audio stream unavailable"));
  signal?.throwIfAborted();
  const url = new URL(target.url);
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("Invalid media URL");
  const fields = Object.entries(target.headers || {}).filter(([key, value]) =>
    /^(user-agent|referer|origin|accept)$/i.test(key) && typeof value === "string" && !/[\x00-\x1f\x7f]/.test(value));
  if (range && /^bytes=\d*-\d*$/.test(range)) fields.push(["Range", range]);
  else if (range) throw new Error("Unsupported audio byte range");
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
        pending = Buffer.concat([pending, chunk]);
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
  const span = response.headers["content-range"]?.match(/^bytes 0-(\d+)\/(\d+)$/);
  const length = /^\d+$/.test(response.headers["content-length"] || "") ? Number(response.headers["content-length"]) : -1;
  const total = span ? Number(span[2]) : response.statusCode === 200 ? length : -1;
  const end = span ? Number(span[1]) : total - 1;
  const bounded = /^bytes=0-(\d+)$/.exec(range || "");
  const kind = !range ? 0 : range === "bytes=0-" ? 1 : bounded ? 2 : 3;
  const requested = bounded ? Number(bounded[1]) : -1;
  if (kind === 2 && (!Number.isSafeInteger(total) || !Number.isSafeInteger(end) || !Number.isSafeInteger(requested))) return 0;
  const action = engine?.prepared_audio_action?.(response.statusCode, kind, end, total, requested);
  if (action !== undefined) return action;
  if (kind === 2 && requested >= 0 && requested <= end && end < total) {
    return response.statusCode === 206 && requested === end ? 1 : 3;
  }
  const full = response.statusCode === 200 || Boolean(span && end + 1 === total);
  const reuse = kind === 0 ? full : kind === 1 || kind === 2 && Boolean(span) && end === requested;
  return !reuse ? 0 : kind === 0 && response.statusCode === 206 ? 2 : 1;
}

function preparedAudioPrefix(response, range, head = false) {
  const last = Number(range.slice("bytes=0-".length));
  const total = response.headers["content-range"]?.split("/")[1] ?? response.headers["content-length"];
  const length = last + 1;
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
  const initial = !range || range.startsWith("bytes=0-");
  const windows = process.platform === "win32";
  return engine?.audio_transport_hedge?.(windows, initial) ?? (windows ? initial ? 55 : 140 : initial ? 70 : 150);
}

module.exports = { openNativeAudio, preparedAudioAction, preparedAudioPrefix, audioTransportHedge };
