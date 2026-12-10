"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let source = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");

function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Audio probe anchor missing: " + before);
  source = source.replace(before, after);
}

replace('const { selectAudioFormats } = require("../audio-format.cjs");',
  'const { selectAudioFormats, firstResponsiveFormat } = require("../audio-format.cjs");');
replace('const player = resolvePlayerStream(id, verify).then(url => checkStream(url));',
  'const player = resolvePlayerStream(id, verify, sourceSignal);');
replace('async function resolvePlayerStream(id, verify) {', 'async function resolvePlayerStream(id, verify, signal) {');
replace('    const playable = formats.filter((format2) => format2?.url && String(format2.mimeType || "").startsWith("audio/"));',
  '    const playable = formats.filter(format => typeof format?.url === "string" && format.url.startsWith("https://") && String(format.mimeType || "").startsWith("audio/"));');
replace('return muxed ? registerStreamUrl(muxed.url, youtubePlaybackHeaders(id)) : null;',
  'if (!muxed) throw new Error("No matching player audio format");\n      return await verifyPlayableStream(registerStreamUrl(muxed.url, youtubePlaybackHeaders(id)), 7000, signal);');
replace(`    const byBitrate = (a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0);
    const mp4 = playable.filter((format2) => String(format2.mimeType).startsWith("audio/mp4")).sort(byBitrate);
    const webm = playable.filter((format2) => String(format2.mimeType).startsWith("audio/webm")).sort(byBitrate);
    return registerStreamUrl((webm[0] || mp4[0] || playable[0]).url, youtubePlaybackHeaders(id));`,
  `    return await firstResponsiveFormat(selectAudioFormats(playable, "audio/webm"),
      (format, attemptSignal) => verifyPlayableStream(registerStreamUrl(format.url, youtubePlaybackHeaders(id)), 7000, attemptSignal),
      url => forgetStream(new URL(url).searchParams.get("key")), signal);`);
replace(`      console.error("YouTube playback blocked:", data?.playabilityStatus?.reason);
      return null;`, `      throw new Error("YouTube playback blocked");`);
replace(`      recordPlayback("YouTube player metadata rejected by recording filter");
      return null;`, `      throw new Error("YouTube player metadata rejected by recording filter");`);
replace(`    recordPlayback(\`YouTube player request \${error.code || error.name}\`);
    console.error("YouTube stream resolve failed:", error);
    return null;`, `    if (!signal?.aborted) recordPlayback(\`YouTube player request \${error.code || error.name}\`);
    throw error;`);
fs.writeFileSync(file, source);
