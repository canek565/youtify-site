"use strict";

const fs = require("node:fs");
const [file, platform] = process.argv.slice(2);
let source = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function replace(before, after) {
  if (!source.includes(before)) throw new Error("Missing first-byte playback anchor: " + before);
  source = source.replace(before, () => after);
}

replace("async function openAudioResponse(target, range, signal) {",
  "async function openAudioResponse(target, range, signal, requireAudioBytes = false) {");
replace('await openAudioResponse(target, "bytes=0-", connection.signal);',
  'await openAudioResponse(target, "bytes=0-", connection.signal, true);');
replace("    await waitForAudioBytes(response, connection.signal);\n", "");

if (platform === "windows") {
  replace(`  const first = openNodeAudioResponse(target, range, withSignal(primary)).then(response => {
    if (isAudioResponse(response.statusCode, response.headers["content-type"])) return response;
    response.destroy();
    throw new Error("Audio stream rejected by the provider");
  });`, `  const primarySignal = withSignal(primary);
  const backupSignal = withSignal(backup);
  const first = openNodeAudioResponse(target, range, primarySignal).then(async response => {
    if (!isAudioResponse(response.statusCode, response.headers["content-type"])) {
      response.destroy();
      throw new Error("Audio stream rejected by the provider");
    }
    if (requireAudioBytes) await waitForAudioBytes(response, primarySignal);
    return response;
  });`);
  replace('signal: withSignal(backup), redirect: "error"', 'signal: backupSignal, redirect: "error"');
  replace(`    return Object.assign(require$$0$2.Readable.fromWeb(response.body), {
      statusCode: response.status, headers: Object.fromEntries(response.headers)
    });`, `    const stream = Object.assign(require$$0$2.Readable.fromWeb(response.body), {
      statusCode: response.status, headers: Object.fromEntries(response.headers)
    });
    if (requireAudioBytes) await waitForAudioBytes(stream, backupSignal);
    return stream;`);
  replace("  const player = resolvePlayerStream(id, verify).then(url => checkStream(url));",
    '  const player = resolvePlayerStream(id, verify, sourceSignal).then(url => { if (!url) throw new Error("Player audio unavailable"); return url; });');
  replace("async function resolvePlayerStream(id, verify) {", "async function resolvePlayerStream(id, verify, signal) {");
  replace(`    const [audio] = playerAudioFormats(data, id, verify);
    return audio ? registerStreamUrl(audio.url) : null;`, `    return await firstResponsiveFormat(playerAudioFormats(data, id, verify),
      (format, attemptSignal) => verifyPlayableStream(registerStreamUrl(format.url), 2200, attemptSignal),
      url => forgetStream(new URL(url).searchParams.get("key")), signal);`);
} else {
  replace(`    const response = await openNodeAudioResponse(target, range, combine(node));
    if (playableMedia(response.statusCode, response.headers["content-type"])) return response;
    response.destroy();
    throw new Error("Node audio response rejected");`, `    const attemptSignal = combine(node);
    const response = await openNodeAudioResponse(target, range, attemptSignal);
    if (!playableMedia(response.statusCode, response.headers["content-type"])) {
      response.destroy();
      throw new Error("Node audio response rejected");
    }
    if (requireAudioBytes) await waitForAudioBytes(response, attemptSignal);
    return response;`);
  replace("  const chromiumAudio = () => openChromiumAudioResponse(target, range, combine(chromium));",
    `  const chromiumAudio = async () => {
    const attemptSignal = combine(chromium);
    const response = await openChromiumAudioResponse(target, range, attemptSignal);
    if (requireAudioBytes) await waitForAudioBytes(response, attemptSignal);
    return response;
  };`);
}
fs.writeFileSync(file, source);
