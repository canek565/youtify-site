"use strict";

const fs = require("node:fs");
const [bundle, platform] = process.argv.slice(2);
let source = fs.readFileSync(bundle, "utf8").replaceAll("\r\n", "\n");
function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Missing catalog anchor " + before);
  source = source.replace(before, after);
}
replace("import { selectPlaybackCandidates,", "import { countCatalogTerms, selectCatalogSources, selectPlaybackCandidates,");
replace("const matched = terms.filter(term => trackWords.includes(term)).length;", "const matched = countCatalogTerms(terms, trackWords);");
const start = source.indexOf('    const sp = group.find((track) => track.platform === "spotify");', source.indexOf('function mergeTracks('));
const end = source.indexOf('    primary.availableOn', start);
if (start < 0 || end < 0) throw new Error("Missing catalogue merge sources");
const priority = platform === "linux" ? "api.studioPriority" : 'track => Number(track.musicVideoType === "MUSIC_VIDEO_TYPE_ATV")';
source = source.slice(0, start) +
  '    const { sp, yt, dz, primary: base, plays } = selectCatalogSources(group, trackAlbumName, ' + priority + ', keepLibraryOrder);\n' +
  '    const primary = { ...base };\n' +
  source.slice(end);
const usage = platform === "linux" ? 'const { sp, yt, dz, primary: base, plays }' : null;
if (usage) replace(usage, 'const { yt, dz, primary: base, plays }');
replace('primary.plays = Math.max(0, ...group.map((track) => track.plays || 0));', "primary.plays = plays;");
fs.writeFileSync(bundle, source);
