"use strict";

const fs = require("node:fs");
const bundle = process.argv[2];
let source = fs.readFileSync(bundle, "utf8").replaceAll("\r\n", "\n");
const start = source.indexOf("function rankTrackSearch(");
const end = source.indexOf("\nfunction sameLibraryRecording(", start);
if (start === -1 || end === -1) throw new Error("Missing track search anchors");
source = source.slice(0, start) + String.raw`function rankTrackSearch(query, tracks, libraryMatches = []) {
  const terms = searchTrackWords(stripStudioAnnotation(query));
  if (!terms.length) return tracks;
  const requestedAlternate = isRemixOrCover({ title: query });
  const candidates = tracks.map(track => {
    const features = searchCatalogFeatures(terms, searchTrackWords(canonicalTitle(track.title)),
      searchTrackWords(String(track.artist || "").replace(/\s*-\s*topic$/i, "")),
      searchTrackWords(canonicalArtist(track.artist)), searchTrackWords(trackAlbumName(track)));
    const alternate = !requestedAlternate && isRemixOrCover(track);
    const catalogueAudio = track.musicVideoType === "MUSIC_VIDEO_TYPE_ATV" || track.youtubeRecording?.musicVideoType === "MUSIC_VIDEO_TYPE_ATV";
    const familiar = features.matchesTitle && libraryMatches.some(item => sameLibraryRecording(item, track));
    return { track, ...features, alternate, catalogueAudio, familiar };
  });
  return rankSearchResults(candidates, terms.length);
}` + source.slice(end);
source = source.replace("import { countCatalogTerms, selectCatalogSources,", "import { searchCatalogFeatures, selectCatalogSources,");
fs.writeFileSync(bundle, source);
