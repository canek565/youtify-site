"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let code = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function replace(before, after) {
  if (code.split(before).length !== 2) throw new Error("Local storage anchor missing or ambiguous: " + before);
  code = code.replace(before, () => after);
}

replace("function configPath() {", `function nativeStorage(operation, file, input) {
  const architecture = { x64: "x86_64", arm64: "aarch64" }[process.arch];
  const helper = process.platform === "win32"
    ? path.join(__dirname, "..", "youtify-audio-stream.exe")
    : path.join(__dirname, "..", "..", "..", "youtify-linux-" + architecture);
  const result = require("node:child_process").spawnSync(helper, [operation, file], {
    input, windowsHide: true, timeout: 30000, maxBuffer: 16 * 1024 * 1024
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error("Native storage operation failed");
  return result.stdout;
}
function configPath() {`);
replace('fs.readFileSync(configPath(), "utf-8")', 'nativeStorage("--storage-read", configPath()).toString("utf8")');
replace('    fs.mkdirSync(path.dirname(configPath()), { recursive: true });\n    fs.writeFileSync(configPath(), JSON.stringify(cache$1, null, 2), "utf-8");',
  '    nativeStorage("--storage-write", configPath(), JSON.stringify(cache$1, null, 2));');
replace('  fs.mkdirSync(DATA_DIR$1, { recursive: true });\n  fs.writeFileSync(STATE_FILE, encrypt$1(JSON.stringify(next, null, 2)));',
  '  nativeStorage("--storage-write", STATE_FILE, encrypt$1(JSON.stringify(next, null, 2)));');
replace('  fs.mkdirSync(path.dirname(file2), { recursive: true });\n  fs.writeFileSync(file2, encrypt(JSON.stringify(value, null, 2)));',
  '  nativeStorage("--storage-write", file2, encrypt(JSON.stringify(value, null, 2)));');
fs.writeFileSync(file, code);
