"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let source = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");

function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Popularity migration anchor missing: " + before);
  source = source.replace(before, after);
}

replace("shuffleTrackOrder, moveTrackOrder, nextTrackIndex", "shuffleTrackOrder, moveTrackOrder, nextTrackIndex, sortTracksByPopularity");
replace("return keepLibraryOrder ? merged : merged.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));",
  'return keepLibraryOrder ? merged : sortTracksByPopularity(merged, "catalogue");');
replace(`const tracks = mergeTracks([], [...songs, ...youtube], deezer)
      .filter(track => trackArtistMatches(track.artist, artist.name))
      .sort((a, b) => (b.plays || b.popularity || 0) - (a.plays || a.popularity || 0));`,
  `const tracks = sortTracksByPopularity(mergeTracks([], [...songs, ...youtube], deezer)
      .filter(track => trackArtistMatches(track.artist, artist.name)), "artist");`);
replace(`return [...albumTracks].sort((a, b) =>
        (Number(b.plays) || 0) - (Number(a.plays) || 0) ||
        (Number(b.popularity) || 0) - (Number(a.popularity) || 0));`,
  'return sortTracksByPopularity(albumTracks, "plays");');
fs.writeFileSync(file, source);
