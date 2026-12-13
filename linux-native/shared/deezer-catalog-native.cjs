"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let code = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function replace(before, after) {
  if (!code.includes(before)) throw new Error("Missing Deezer catalog anchor: " + before);
  code = code.replace(before, () => after);
}
function range(from, to, after) {
  const start = code.indexOf(from);
  const end = code.indexOf(to, start);
  if (start < 0 || end <= start) throw new Error("Missing Deezer catalog block: " + from);
  code = code.slice(0, start) + after + code.slice(end);
}
replace(`function nativeStorage(operation, file, input, directory) {
  const architecture`, `function nativeHelperPath() {
  const architecture`);
replace('  const helper = process.platform === "win32"', '  return process.platform === "win32"');
replace('  const result = require("node:child_process").spawnSync(helper, directory ?',
  '}\nfunction nativeStorage(operation, file, input, directory) {\n  const result = require("node:child_process").spawnSync(nativeHelperPath(), directory ?');
replace("async function searchDeezerArtists(query) {", `function normalizeDeezer(mode, rows) {
  return new Promise((resolve, reject) => {
    const child = require("node:child_process").execFile(nativeHelperPath(), ["--deezer-catalog", mode],
      { windowsHide: true, timeout: 30000, maxBuffer: 16 * 1024 * 1024 }, (error, stdout) => {
        if (error) return reject(error);
        try { resolve(JSON.parse(stdout)); } catch (cause) { reject(cause); }
      });
    child.stdin.on("error", reject);
    child.stdin.end(JSON.stringify(rows || []), "utf8");
  });
}
async function searchDeezerArtists(query) {`);
range("  return (data?.data || []).filter((item) => item?.id && item?.name).map(", "\nasync function searchDeezer(",
  '  return normalizeDeezer("artists", data?.data);\n}');
replace("  return (data?.data || []).filter(item => item?.id && item?.title && item.artist?.name).map(mapDeezerTrack);",
  '  return normalizeDeezer("tracks", data?.data);');
range("function mapDeezerTrack(item) {", "async function fetchDeezer(", "");
range('      const tracks = top.status === "fulfilled" ?', "      if (!withGenres", `      const [tracks, artists] = await Promise.all([
        top.status === "fulfilled" ? normalizeDeezer("top", top.value?.data) : [],
        related.status === "fulfilled" ? normalizeDeezer("related", related.value?.data) : []
      ]);
`);
if (code.includes("mapDeezerTrack")) throw new Error("Unmigrated Deezer track mapper");
fs.writeFileSync(file, code);
