"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");

const run = promisify(execFile);
const apiHost = "api.soundcloud.com";
const maxAudioBytes = 512 * 1024 * 1024;

function parseTrack(value) {
  try {
    const url = new URL(value);
    if (url.origin === "https://soundcloud.com" && !url.username && !url.password
      && /^\/[a-z0-9_-]+\/[a-z0-9_-]+\/?$/i.test(url.pathname)) {
      return new URL(url.pathname, url.origin);
    }
  } catch {}
}

function approvedUrl(url) {
  return url.protocol === "https:" && !url.port && !url.username && !url.password &&
    (url.hostname === apiHost || url.hostname.endsWith(".sndcdn.com"));
}

async function request(url, token, accept, signal, apiOnly = false) {
  for (let hop = 0; hop < 5; hop++) {
    if (!approvedUrl(url) || (apiOnly && url.hostname !== apiHost)) throw new Error("invalid_source");
    const headers = { Accept: accept };
    if (url.hostname === apiHost) headers.Authorization = "OAuth " + token;
    const response = await fetch(url, { headers, redirect: "manual", signal });
    if (response.status < 300 || response.status >= 400) return response;
    const location = response.headers.get("location");
    await response.body?.cancel();
    if (!location) throw new Error("invalid_source");
    url = new URL(location, url);
  }
  throw new Error("invalid_source");
}

async function findDownload(track, token) {
  const url = new URL("https://" + apiHost + "/resolve");
  url.searchParams.set("url", track.href);
  const response = await request(url, token, "application/json", AbortSignal.timeout(10000), true);
  if (!response.ok) {
    await response.body?.cancel();
    return { status: response.status === 401 ? "service_required" : "unavailable" };
  }
  const data = await response.json();
  if (data.downloadable !== true || typeof data.download_url !== "string") return { status: "unavailable" };
  const download = new URL(data.download_url);
  if (!approvedUrl(download) || download.hostname !== apiHost || !/^\/tracks\/[^/]+\/download\/?$/.test(download.pathname)) {
    return { status: "unavailable" };
  }
  return { download };
}

async function saveOriginal(url, token, file) {
  const signal = AbortSignal.timeout(120000);
  let response = await request(url, token, "*/*", signal);
  if (response.ok && response.headers.get("content-type")?.startsWith("application/json")) {
    const data = await response.json();
    const target = new URL(data.redirectUri || data.redirect_uri || data.location);
    if (!approvedUrl(target) || target.hostname === apiHost) throw new Error("invalid_source");
    response = await request(target, token, "*/*", signal);
  }
  if (!response.ok || !response.body || Number(response.headers.get("content-length")) > maxAudioBytes) {
    await response.body?.cancel();
    throw new Error("unavailable");
  }
  let bytes = 0;
  const limit = new Transform({
    transform(chunk, _encoding, callback) {
      bytes += chunk.length;
      callback(bytes > maxAudioBytes ? new Error("file_too_large") : null, chunk);
    }
  });
  await pipeline(response.body, limit, fs.createWriteStream(file, { flags: "wx", mode: 0o600 }), { signal });
}

async function convert(input, directory, title) {
  const architecture = { x64: "x86_64", arm64: "aarch64" }[process.arch];
  const helper = process.platform === "win32" ? path.join(__dirname, "youtify-audio-stream.exe") :
    architecture && path.join(__dirname, "..", "..", "youtify-linux-" + architecture);
  if (!helper) return { status: "failed" };
  try {
    const { stdout } = await run(helper, ["--export-mp3", input, directory, title],
      { windowsHide: true, timeout: 120000, maxBuffer: 65536 });
    return { status: "saved", file: stdout.trim() };
  } catch (error) {
    return { status: error.stderr?.trim() === "encoder_missing" ? "encoder_missing" : "failed" };
  }
}

async function exportMp3(dialog, options) {
  const track = options?.source ? parseTrack(options.source) : null;
  const token = process.env.YOUTIFY_SOUNDCLOUD_ACCESS_TOKEN;
  const local = options?.local === true;
  if (!local && !track) return { status: "unavailable" };
  if (!local && !token) return { status: "service_required" };
  let staging;
  try {
    const resolved = local ? null : await findDownload(track, token);
    if (resolved?.status) return resolved;
    const selection = local && await dialog.chooseAudioFile(String(options.openLabel || "Open audio").slice(0, 100));
    let input = selection?.filePaths?.[0];
    if (local && !input) return { status: "cancelled" };
    const directory = await dialog.chooseProfileFolder(String(options.folderLabel || "Save MP3").slice(0, 100));
    if (!directory) return { status: "cancelled" };
    if (!local) {
      staging = await fs.promises.mkdtemp(path.join(os.tmpdir(), "youtify-mp3-"));
      input = path.join(staging, "original");
      await saveOriginal(resolved.download, token, input);
    }
    const title = local ? path.parse(input).name : String(options.title || "Youtify").slice(0, 200);
    return await convert(input, directory, title);
  } catch (error) {
    return { status: error.message === "unavailable" ? "unavailable" : "failed" };
  } finally {
    if (staging) await fs.promises.rm(staging, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { exportMp3 };
