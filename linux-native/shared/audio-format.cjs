"use strict";

const { readFileSync } = require("node:fs");
const path = require("node:path");

let engine;
try {
  const file = path.join(__dirname, "renderer/assets/track-selection.wasm");
  engine = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(file))).exports;
} catch {
  // Keep playback available if the optional WebAssembly module cannot be loaded.
}

function codecPreference(mime, preferred) {
  if (mime.startsWith(preferred)) return 0;
  if (mime.startsWith("audio/mp4") || mime.startsWith("audio/webm")) return 1;
  return 2;
}

function selectAudioFormats(formats, preferred) {
  if (formats.length < 2) return formats;
  const pointer = engine?.prepare_audio_formats?.(formats.length);
  if (pointer) {
    const rows = new Float64Array(engine.memory.buffer, pointer, formats.length * 4);
    const urls = new Map();
    const mimes = new Map();
    const identity = (values, value) => {
      if (!values.has(value)) values.set(value, values.size);
      return values.get(value);
    };
    for (const [index, format] of formats.entries()) {
      const mime = format.mimeType.split(";")[0];
      const offset = index * 4;
      const preference = codecPreference(mime, preferred);
      rows[offset] = preference;
      rows[offset + 1] = preference === 2 ? 0 : Number(format.bitrate) || 0;
      rows[offset + 2] = identity(urls, format.url);
      rows[offset + 3] = identity(mimes, mime);
    }
    const count = engine.choose_audio_formats(formats.length);
    if (count === 2) return [formats[rows[0]], formats[rows[1]]];
    if (count === 1) return [formats[rows[0]]];
  }
  const ordered = [...formats].sort((a, b) => {
    const first = codecPreference(a.mimeType, preferred);
    const second = codecPreference(b.mimeType, preferred);
    return first - second || (first === 2 ? 0 : (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0));
  });
  const primary = ordered[0];
  const alternative = ordered.find(format => format.url !== primary.url &&
    format.mimeType.split(";")[0] !== primary.mimeType.split(";")[0]);
  return alternative ? [primary, alternative] : [primary];
}

async function firstResponsiveFormat(formats, open, discard, signal, alternateDelay = 120) {
  const [primary, alternate] = formats;
  signal?.throwIfAborted();
  if (!primary) throw new Error("No matching audio format");
  if (!alternate) return open(primary, signal);

  const controllers = [new AbortController(), new AbortController()];
  let winner;
  function attempt(format, index) {
    const attemptSignal = signal ? AbortSignal.any([signal, controllers[index].signal]) : controllers[index].signal;
    attemptSignal.throwIfAborted();
    return open(format, attemptSignal).then(url => {
      if (winner || attemptSignal.aborted) {
        discard(url);
        throw new Error("Another audio format was selected");
      }
      winner = url;
      controllers[1 - index].abort();
      return url;
    });
  }
  let timer;
  try {
    const first = attempt(primary, 0);
    const second = Promise.race([
      first.then(() => false, () => true),
      new Promise(resolve => { timer = setTimeout(() => resolve(true), alternateDelay); })
    ]).then(needed => {
      if (!needed) throw new Error("Alternate audio unnecessary");
      return attempt(alternate, 1);
    });
    return await Promise.any([first, second]);
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { selectAudioFormats, firstResponsiveFormat };
