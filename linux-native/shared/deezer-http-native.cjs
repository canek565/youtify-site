"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let code = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const start = code.indexOf("function normalizeDeezer(");
const end = code.indexOf("const USER_AGENT$1", start);
if (start < 0 || end < 0 || !code.slice(start, end).includes("async function getRecommendations(")) {
  throw new Error("Missing Deezer catalog and recommendations");
}
code = code.slice(0, start) + `function searchDeezerArtists(query) {
  return runNativeCatalog(["--deezer-catalog", "search-artists"], { query });
}
function searchDeezer(query, index = 0, limit = 100) {
  return runNativeCatalog(["--deezer-catalog", "search-tracks"], { query, index, limit });
}
function getRecommendations(input) {
  return runNativeCatalog(["--deezer-catalog", "recommendations"], input ?? null);
}
` + code.slice(end);
code = code.replace(/^const USER_AGENT\$2 = .*;\n/m, "");
fs.writeFileSync(file, code);
