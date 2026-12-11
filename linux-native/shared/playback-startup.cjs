"use strict";

const fs = require("node:fs");
const [backendFile, rendererFile, platform] = process.argv.slice(2);
const linux = platform === "linux";
function replace(source, before, after) {
  if (source.split(before).length !== 2) throw new Error("Missing playback anchor: " + before);
  return source.replace(before, after);
}

let backend = fs.readFileSync(backendFile, "utf8").replaceAll("\r\n", "\n");
backend = backend.replace(/const \{ selectAudioFormats(?:, firstResponsiveFormat)? \} = require\("\.\.\/audio-format\.cjs"\);/,
  'const { selectAudioFormats, firstResponsiveFormat, extractorHedgeDelay } = require("../audio-format.cjs");');
backend = replace(backend, "setTimeout(resolve, 350)", "setTimeout(resolve, extractorHedgeDelay)");
const regionStart = backend.indexOf("  const [primary, secondary]", backend.indexOf("async function resolveDirectPlayerStream"));
const regionEnd = backend.indexOf("\n}\n", regionStart);
if (regionStart < 0 || regionEnd < 0) throw new Error("Missing direct audio probe");
const headers = linux ? "youtubePlaybackHeaders(id, directPlayerUserAgent)" : '{ "User-Agent": directPlayerUserAgent }';
backend = backend.slice(0, regionStart) + [
  '  const formats = playerAudioFormats(await response.json(), id, verify);',
  '  return firstResponsiveFormat(formats,',
  '    (format, attemptSignal) => verifyPlayableStream(registerStreamUrl(format.url, ' + headers + '), 1600, attemptSignal),',
  '    url => forgetStream(new URL(url).searchParams.get("key")), signal);'
].join("\n") + backend.slice(regionEnd);
if (!linux) {
  backend = replace(backend, "const player = resolvePlayerStream(id, verify).then(url => checkStream(url));",
    "const player = resolvePlayerStream(id, verify, sourceSignal);");
  backend = replace(backend, "async function resolvePlayerStream(id, verify) {",
    "async function resolvePlayerStream(id, verify, signal) {");
  backend = replace(backend, '    const [audio] = playerAudioFormats(data, id, verify);\n    return audio ? registerStreamUrl(audio.url) : null;',
    '    return await firstResponsiveFormat(playerAudioFormats(data, id, verify),\n' +
    '      (format, attemptSignal) => verifyPlayableStream(registerStreamUrl(format.url), 7000, attemptSignal),\n' +
    '      url => forgetStream(new URL(url).searchParams.get("key")), signal);');
  backend = replace(backend, '      console.error("YouTube playback blocked:", data?.playabilityStatus?.reason);\n      return null;',
    '      throw new Error("YouTube playback blocked");');
  backend = replace(backend, '    console.error("YouTube stream resolve failed:", error);\n    return null;',
    '    if (!signal.aborted) console.error("YouTube stream resolve failed:", error);\n    throw error;');
}

let renderer = fs.readFileSync(rendererFile, "utf8").replaceAll("\r\n", "\n");
renderer = replace(renderer, "import { updateSearchHistory,", "import { selectPlaybackCandidates, playbackHedgeDelay, updateSearchHistory,");
const start = renderer.indexOf("function rankPlaybackCandidates");
const end = renderer.indexOf("\nfunction shuffleTracks", start);
if (start < 0 || end < 0) throw new Error("Missing candidate selection");
let playback = renderer.slice(start, end).replace(/const matches = candidates\.filter\(item => item\.youtubeId[^\n]+/,
  "const matches = selectPlaybackCandidates(candidates, seen, liveFallback, " + !linux + ", " + linux + ")" +
  ".filter(item => api.matchesPlaybackRecording(track, item, liveFallback));");
if (!playback.includes("const matches = selectPlaybackCandidates")) throw new Error("Missing recording candidate filter");
if (linux) {
  playback = playback.replace("setTimeout(() => resolve(true), 160)", "setTimeout(() => resolve(true), playbackHedgeDelay(4))")
    .replace("searchTimer = window.setTimeout(() => resolve(true), 100)", "searchTimer = window.setTimeout(() => resolve(true), playbackHedgeDelay(2))");
} else {
  playback = playback.replace("() => tryBatch(offset + 2), 160", "() => tryBatch(offset + 2), playbackHedgeDelay(4)")
    .replace("excluded.length ? 0 : 100", "excluded.length ? 0 : playbackHedgeDelay(3)")
    .replace(", findStudio, 65)", ", findStudio, playbackHedgeDelay(2))");
}
renderer = renderer.slice(0, start) + playback + renderer.slice(end);

fs.writeFileSync(backendFile, backend);
fs.writeFileSync(rendererFile, renderer);
