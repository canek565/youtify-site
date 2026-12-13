"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let code = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function replace(before, after) {
  if (!code.includes(before)) throw new Error("Missing Spotify catalog anchor: " + before);
  code = code.replace(before, () => after);
}
const start = code.indexOf("function mapTrack(item) {");
const end = code.indexOf("async function requestSpotifySearch(", start);
if (start < 0 || end <= start) throw new Error("Spotify mapper missing");
code = code.slice(0, start) + code.slice(end);
replace(`  return {
    tracks: (data.tracks?.items || []).map(mapTrack).filter((track) => track !== null),
    nextOffset: data.tracks?.next && offset + 10 <= 1000 ? offset + 10 : null
  };`, '  return runNativeCatalog(["--spotify-catalog"], { page: data?.tracks, offset });');
replace('function normalizeDeezer(mode, rows) {', 'function runNativeCatalog(args, value) {');
replace('execFile(nativeHelperPath(), ["--deezer-catalog", mode],', 'execFile(nativeHelperPath(), args,');
replace('child.stdin.end(JSON.stringify(rows || []), "utf8");', 'child.stdin.end(JSON.stringify(value), "utf8");');
replace("async function searchDeezerArtists(query) {", `function normalizeDeezer(mode, rows) {
  return runNativeCatalog(["--deezer-catalog", mode], rows || []);
}
async function searchDeezerArtists(query) {`);
fs.writeFileSync(file, code);
