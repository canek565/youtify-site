"use strict";

const { readFileSync } = require("node:fs");
const path = require("node:path");

try {
  const file = path.join(__dirname, "renderer/assets/track-selection.wasm");
  // The backend uses the numeric and recording-check exports without renderer track objects.
  const imports = { catalog: { same_recording: () => 0 } };
  module.exports = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(file)), imports).exports;
} catch {
  module.exports = null;
}
