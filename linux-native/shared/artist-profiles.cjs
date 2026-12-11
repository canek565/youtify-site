"use strict";

const fs = require("node:fs");
const bundle = process.argv[2];
let source = fs.readFileSync(bundle, "utf8").replaceAll("\r\n", "\n");
const start = source.indexOf("function deriveArtists(tracks) {");
const end = source.indexOf("\nfunction usesVideoCut(", start);
if (start === -1 || end === -1) throw new Error("Missing artist profile anchors");
source = source.slice(0, start) + String.raw`function deriveArtists(tracks) {
  const candidates = [];
  for (const track of tracks) {
    const name = trackArtistProfileName(track);
    if (!meaningfulArtist(name) || isRemixOrCover(track)) continue;
    candidates.push({
      id: "artist:" + artistProfileKey(name),
      name,
      artwork: track.artistArtwork || "",
      popularity: Math.max(track.plays || 0, (track.popularity || 0) * 1e3),
      trackIds: [track.id],
      externalUrl: "https://music.youtube.com/search?q=" + encodeURIComponent(name)
    });
  }
  return sortByNumericRank(mergeArtistProfiles(candidates, artistProfileKey, true), artist => Number(artist.popularity));
}
function selectArtistResults(query, tracks, catalog) {
  const matchingTracks = tracks.filter(track => artistSearchScore(track.artist, query) || artistSearchScore(canonicalTitle(track.title), query) === 2);
  const inferred = deriveArtists(matchingTracks);
  const candidates = [...catalog.filter(item => artistSearchScore(item.name, query)), ...inferred]
    .filter(artist => meaningfulArtist(artist.name))
    .map(artist => ({ ...artist, name: artistProfileName(artist.name) }));
  return sortByNumericRank(mergeArtistProfiles(candidates, artistProfileKey, false),
    artist => artistSearchScore(artist.name, query), artist => Number(artist.popularity));
}` + source.slice(end);
if (!source.includes("import { searchCatalogFeatures,")) throw new Error("Missing track ranker import");
source = source.replace("import { searchCatalogFeatures,", "import { mergeArtistProfiles, searchCatalogFeatures,");
fs.writeFileSync(bundle, source);
