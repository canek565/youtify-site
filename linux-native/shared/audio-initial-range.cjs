"use strict";

const fs = require("node:fs");
const [file, platform] = process.argv.slice(2);
let code = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function replace(before, after) {
  if (!code.includes(before)) throw new Error("Missing prepared audio range anchor: " + before);
  code = code.replace(before, () => after);
}
replace("openNativeAudio, preparedAudioAction, audioTransportHedge", "openNativeAudio, preparedAudioAction, preparedAudioPrefix, audioTransportHedge");
if (platform === "windows") {
  replace("    const response = ready || await openAudioResponse(target, range, connection.signal, !head);",
    "    const response = action === 3 ? preparedAudioPrefix(ready, range, head) :\n      ready || await openAudioResponse(target, range, connection.signal, !head);");
} else {
  replace("    if (action === 2) {", "    if (action === 3) return preparedAudioPrefix(prepared, range);\n    if (action === 2) {");
}
fs.writeFileSync(file, code);
