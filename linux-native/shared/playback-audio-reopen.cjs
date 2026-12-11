"use strict";

const fs = require("node:fs");
const [file, platform] = process.argv.slice(2);
const text = fs.readFileSync(file, "utf8");
const [before, after] = platform === "windows"
  ? ["const response = ready || await openAudioResponse(target, range, connection.signal);",
     "const response = ready || await openAudioResponse(target, range, connection.signal, !head);"]
  : ["return openAudioResponse(target, range, signal);",
     "return openAudioResponse(target, range, signal, true);"];
if (!text.includes(after)) {
  if (!text.includes(before)) throw new Error("Audio reopen anchor missing");
  fs.writeFileSync(file, text.replace(before, after));
}
