"use strict";

const fs = require("node:fs");
const path = require("node:path");
const [file, platform] = process.argv.slice(2);
let code = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function replace(before, after) {
  if (!code.includes(before)) throw new Error("Missing audio transport anchor: " + before);
  code = code.replace(before, () => after);
}
replace("function openNodeAudioResponse(target, range, signal, redirects = 0) {",
  `const { openNativeAudio, preparedAudioAction, audioTransportHedge } = require("../native-audio-stream.cjs");
async function openNodeAudioResponse(target, range, signal) {
  try {
    return await openNativeAudio({ ...target, headers: { "User-Agent": USER_AGENT$1, ...target.headers } }, range, signal);
  } catch {
    signal?.throwIfAborted();
    return openLegacyAudioResponse(target, range, signal);
  }
}
function openLegacyAudioResponse(target, range, signal, redirects = 0) {`);
replace("resolve(openNodeAudioResponse({ ...target, url: new URL(response.headers.location, url).href }, range, signal, redirects + 1));",
  "resolve(openLegacyAudioResponse({ ...target, url: new URL(response.headers.location, url).href }, range, signal, redirects + 1));");
if (platform === "linux") {
  replace('const preferNode = target.headers?.["User-Agent"] === directPlayerUserAgent;', 'const preferNode = true;');
  replace("preferNode ? 110 : 220", "audioTransportHedge(range)");
  const start = code.indexOf("  const held = target.prepared?.response;");
  const end = code.indexOf("      prepared.headers = { ...prepared.headers };", start);
  if (start < 0 || end < 0) throw new Error("Missing prepared audio response");
  code = code.slice(0, start) + `  const action = preparedAudioAction(target.prepared?.response, range);
  const prepared = action ? detachPreparedAudio(target) : null;
  if (prepared && !prepared.destroyed) {
    if (action === 2) {
` + code.slice(end);
} else {
  replace("timer = setTimeout(() => resolve(true), 180);", "timer = setTimeout(() => resolve(true), audioTransportHedge(range));");
  replace("timer = setTimeout(resolve, 350);", "timer = setTimeout(resolve, extractorHedgeDelay);");
  const start = code.indexOf("    const span = held?.headers");
  const end = code.indexOf("    const response = ready ||", start);
  if (start < 0 || end < 0) throw new Error("Missing prepared audio response");
  code = code.slice(0, start) + `    const action = preparedAudioAction(held, range);
    const ready = action ? (head ? held : detachPreparedAudio(target)) : null;
` + code.slice(end);
  replace("const fullBody = ready && !range && response.statusCode === 206;", "const fullBody = ready && action === 2;");
}
fs.copyFileSync(path.join(__dirname, "native-audio-stream.cjs"), path.resolve(path.dirname(file), "../native-audio-stream.cjs"));
fs.writeFileSync(file, code);
