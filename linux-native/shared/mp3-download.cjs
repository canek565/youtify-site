"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");

const run = promisify(execFile);
const apiHost = "api.soundcloud.com";

function parseTrack(value) {
  try {
    const url = new URL(value);
    if (["https://soundcloud.com","https://www.soundcloud.com","https://m.soundcloud.com"].includes(url.origin) && !url.username && !url.password
      && /^\/[a-z0-9_-]+\/[a-z0-9_-]+\/?$/i.test(url.pathname)) {
      return new URL(url.pathname, "https://soundcloud.com");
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
  if (data.downloadable !== true || data.has_downloads_left === false) return { status: "unavailable" };
  const endpoint=data.download_url || (/^\d+$/.test(String(data.id)) ? "/tracks/"+data.id+"/download" : "");
  const download = new URL(endpoint, "https://"+apiHost);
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
  if (response.status !== 200 || !response.body) {
    await response.body?.cancel();
    throw new Error("unavailable");
  }
  await savePlaybackSource(null,file,async()=>response,true);
}

function helperPath() {
  const architecture = { x64: "x86_64", arm64: "aarch64" }[process.arch];
  const helper = process.platform === "win32" ? path.join(__dirname, "youtify-audio-stream.exe") :
    architecture && path.join(__dirname, "..", "..", "youtify-linux-" + architecture);
  return helper;
}
async function convert(input, directory, title, ext) {
  const helper = helperPath();
  if (!helper) return { status: "failed" };
  try {
    const { stdout } = await run(helper, ["--export-mp3", input, directory, title, ...(ext ? [ext] : [])],
      { windowsHide: true, timeout: 120000, maxBuffer: 65536 });
    return { status: "saved", file: stdout.trim() };
  } catch (error) {
    return { status: error.stderr?.trim() === "encoder_missing" ? "encoder_missing" : "failed" };
  }
}

function playbackStream(value, port) {
  if (!Number.isInteger(port) || port < 1 || port > 65535 || typeof value !== "string") return null;
  try {
    const source = new URL(value);
    if (source.origin !== "https://audio.youtify.local" && source.origin !== "http://127.0.0.1:" + port) return null;
    if (source.username || source.password || source.pathname !== "/stream") return null;
    const key = source.searchParams.get("key");
    if (!/^[a-z0-9-]{10,80}$/i.test(key || "")) return null;
    const stream = new URL("http://127.0.0.1:" + port + "/stream");
    stream.searchParams.set("key", key);
    return stream;
  } catch { return null; }
}

async function sendResponse(pipe,response,original) {
  const write = data => new Promise((resolve,reject) => {
    pipe.write(data,error => error ? reject(error) : resolve());
  });
  const frame = async data => {
    const size = Buffer.alloc(4);
    size.writeUInt32BE(data.byteLength);
    await write(size);
    if (data.byteLength) await write(data);
  };
  const get = name => response.headers.get(name) || "";
  if (!response.body) throw new Error("unavailable");
  const header = original ? get("content-length") :
    [response.status,get("content-type"),get("content-range"),get("content-length")].join("\n");
  await frame(Buffer.from(header));
  for await (const chunk of response.body) {
    if (chunk.byteLength) await frame(chunk);
  }
  await frame(Buffer.alloc(0));
}

async function savePlaybackSource(stream,file,openStream,original=false) {
  const abort = new AbortController();
  const signal = AbortSignal.any([abort.signal,AbortSignal.timeout(120000)]);
  const child = require("node:child_process").spawn(helperPath(),["--export-mp3",original?"--original":"--assemble",file],{
    windowsHide:true,stdio:["pipe","pipe","pipe"]
  });
  let reason = "",format;
  child.stderr.on("data",chunk=>{ reason+=chunk; });
  child.stdin.on("error",()=>abort.abort());
  const done = new Promise(resolve=>{
    child.once("error",()=>{ abort.abort();resolve(false); });
    child.once("close",code=>{ abort.abort();resolve(code===0); });
  });
  const lines = require("node:readline").createInterface({input:child.stdout,crlfDelay:Infinity});
  const stop = ()=>child.stdin.destroy();
  signal.addEventListener("abort",stop,{once:true});
  try {
    for await (const line of lines) {
      if (line.startsWith("saved ")) { format=line.slice(6);continue; }
      if (!line.startsWith("request ")) throw new Error("unavailable");
      const pending=line.slice(8).split(",").map(async range=>{
        try {
          const response=await openStream(stream,signal,range);
          response.body?.on?.("error",()=>{});
          return response;
        } catch { return null; }
      });
      for (const item of pending) {
        const response=await item;
        if (!response) throw new Error("unavailable");
        await sendResponse(child.stdin,response,original);
      }
    }
    if (!(await done) || !format) throw new Error(reason.trim() || "unavailable");
    return format;
  } catch(error) {
    abort.abort();
    await done;
    throw reason.trim()==="unavailable" ? new Error("unavailable") : error;
  } finally {
    lines.close();
    abort.abort();
  }
}

async function savePlaybackDownload(dialog, options, stream, openStream) {
  const directory = await dialog.chooseProfileFolder(String(options.folderLabel || "Save audio").slice(0, 100));
  if (!directory) return { status: "cancelled" };
  const staging = await fs.promises.mkdtemp(path.join(os.tmpdir(), "youtify-download-"));
  try {
    const input = path.join(staging, "original");
    const format = await savePlaybackSource(stream, input, openStream);
    const title = String(options.title || "Youtify").slice(0, 120);
    if (format !== "mp3") {
      const converted = await convert(input, directory, title);
      if (converted.status !== "encoder_missing") return converted;
    }
    const saved = await convert(input,directory,title,format);
    return saved.status === "saved" ? { ...saved, format, file:path.join(directory,saved.file) } : saved;
  } finally {
    await fs.promises.rm(staging, { recursive: true, force: true }).catch(() => {});
  }
}

async function originalFormat(input){
  const handle=await fs.promises.open(input,"r");
  try{
    const h=Buffer.alloc(16);
    if((await handle.read(h,0,h.length,0)).bytesRead<16)return null;
    if(h.toString("ascii",0,4)==="RIFF"&&h.toString("ascii",8,12)==="WAVE")return "wav";
    if(h.toString("ascii",0,4)==="OggS")return "ogg";
    if(h.toString("ascii",0,4)==="fLaC")return "flac";
    if(h.toString("ascii",4,8)==="ftyp")return "m4a";
    if(h.readUInt32BE(0)===0x1a45dfa3)return "webm";
    return null;
  }finally{await handle.close()}
}
async function exportMp3(dialog, options, port, openStream = (url, signal, range) => fetch(url, { headers: { Range: range }, redirect: "error", signal })) {
  if(options?.offline && (options.stream || options.local))return {status:"unavailable"};
  if (options?.stream) {
    const stream = playbackStream(options.stream, port);
    if (!stream) return { status: "unavailable" };
    try {
      return await savePlaybackDownload(dialog, options, stream, openStream);
    } catch (error) {
      return { status: error.message === "unavailable" ? "unavailable" : "failed" };
    }
  }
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
    if(options.offline){
      staging=await fs.promises.mkdtemp(path.join(os.tmpdir(),"youtify-offline-"));
      input=path.join(staging,"original");
      await saveOriginal(resolved.download,token,input);
      const result=await convert(input,staging,"track");
      if(result.status==="encoder_missing"){
        const format=await originalFormat(input);
        if(!format)return result;
        if((await fs.promises.stat(input)).size>24*1024*1024)return {status:"too_large"};
        return {status:"saved",format,data:await fs.promises.readFile(input,"base64")};
      }
      if(result.status!=="saved")return result;
      if(!/^track\.mp3$/i.test(result.file))return {status:"failed"};
      const file=path.join(staging,result.file);
      if((await fs.promises.stat(file)).size>24*1024*1024)return {status:"too_large"};
      return {status:"saved",data:await fs.promises.readFile(file,"base64")};
    }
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
