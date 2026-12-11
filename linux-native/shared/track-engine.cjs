"use strict";

const { readFileSync } = require("node:fs");
const path = require("node:path");

module.exports = null;
for (const relative of ["renderer/assets/track-selection.wasm", "track-selection.wasm"]) {
  try {
    const file = path.join(__dirname, relative);
    // The backend uses the numeric and recording-check exports without renderer track objects.
    const imports = { catalog: { same_recording: () => 0 } };
    module.exports = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(file)), imports).exports;
    break;
  } catch {}
}
