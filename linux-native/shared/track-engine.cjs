"use strict";

const { readFileSync } = require("node:fs");
const path = require("node:path");

try {
  const file = path.join(__dirname, "renderer/assets/track-selection.wasm");
  module.exports = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(file))).exports;
} catch {
  module.exports = null;
}
