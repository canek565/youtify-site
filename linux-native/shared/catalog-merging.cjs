"use strict";

const fs = require("node:fs");
const bundle = process.argv[2];
let source = fs.readFileSync(bundle, "utf8").replaceAll("\r\n", "\n");
function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Missing recording merge anchor: " + before);
  source = source.replace(before, after);
}
replace("import { queueMode,", "import { groupCatalogRecordings, locateCatalogRecording, selectRelatedCatalogRecordings, queueMode,");
replace('  return (tracks.find(track => track.id === current.id) ||\n    tracks.find(track => sameLibraryRecording(track, current)))?.id ?? null;',
  '  return locateCatalogRecording(tracks, current, sameLibraryRecording)?.id ?? null;');
const start = source.indexOf("  const groups =", source.indexOf("function mergeTracks("));
const end = source.indexOf("  const merged = orderedGroups.map", start);
if (start < 0 || end < 0) throw new Error("Missing catalogue recording grouping");
source = source.slice(0, start) + [
  "  const allowLive = includeLive || keepLibraryOrder || useStore.getState().config.allowLiveVersions;",
  "  const tracks = [...spotify, ...youtube, ...deezer].map(localizeTrack).filter(track => allowLive || !isLiveTrack(track));",
  "  const keyOf = track => {",
  "    const [title, artist] = api.recordingIdentity(track);",
  '    return title && artist ? title + "|" + isLiveTrack(track) : track.id;',
  "  };",
  "  const orderedGroups = groupCatalogRecordings(tracks, keyOf, sameLibraryRecording, matchCatalogRow);"
].join("\n") + "\n" + source.slice(end);
replace('    const otherSources = (selectedRelease?.tracks || [])\n      .filter(track => albumTracks.some(item => sameLibraryRecording(item, track)));',
  '    const otherSources = selectRelatedCatalogRecordings(albumTracks, selectedRelease?.tracks || [], sameLibraryRecording);');
fs.writeFileSync(bundle, source);
