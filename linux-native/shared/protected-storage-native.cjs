"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let code = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function replace(before, after) {
  if (code.split(before).length !== 2) throw new Error("Protected storage anchor missing: " + before);
  code = code.replace(before, () => after);
}
function replaceRange(from, until, after) {
  const start = code.indexOf(from);
  const end = code.indexOf(until, start);
  if (start < 0 || end <= start) throw new Error("Protected storage block missing: " + from);
  code = code.slice(0, start) + after + "\n" + code.slice(end);
}

replace("function nativeStorage(operation, file, input)", "function nativeStorage(operation, file, input, directory)");
replace("spawnSync(helper, [operation, file], {", "spawnSync(helper, directory ? [operation, directory, file] : [operation, file], {");
replaceRange('const FALLBACK_KEY$2 = "youtify-sync-v1";', "function writeSiteConfig(", `function getSyncState() {
  return JSON.parse(nativeStorage("--sync-read", STATE_FILE, undefined, DATA_DIR$1));
}
function setSyncState(patch) {
  return JSON.parse(nativeStorage("--sync-write", STATE_FILE, JSON.stringify(patch ?? {}), DATA_DIR$1));
}`);
replaceRange('const FALLBACK_KEY$1 = "youtify-accounts-v1";', "function hashPassword(", `function readPlain(file2) {
  try {
    if (!fs.existsSync(file2)) return null;
    return JSON.parse(nativeStorage("--storage-read", path.resolve(file2)));
  } catch {
    return null;
  }
}
function readEncrypted(encryptedFile, oldPlainFile) {
  let bytes;
  if (fs.existsSync(encryptedFile)) {
    try { bytes = nativeStorage("--protected-read", encryptedFile, undefined, DATA_DIR); }
    catch {}
    if (bytes?.length) {
      try { return JSON.parse(bytes); }
      catch { return null; }
    }
  }
  const legacy = readPlain(oldPlainFile);
  if (legacy !== null) {
    writeEncrypted(encryptedFile, legacy);
    try { fs.unlinkSync(oldPlainFile); } catch {}
  }
  return legacy;
}
function writeEncrypted(file2, value) {
  nativeStorage("--protected-write", file2, JSON.stringify(value, null, 2), DATA_DIR);
}`);
fs.writeFileSync(file, code);
