"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let source = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");

function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Catalog order anchor missing: " + before);
  source = source.replace(before, after);
}

replace('collectionDuration, buildPlaybackQueue }', 'collectionDuration, buildPlaybackQueue, sortByNumericRank }');
replace('return Array.from(artists.values()).sort((a, b) => b.popularity - a.popularity);',
  'return sortByNumericRank([...artists.values()], artist => Number(artist.popularity));');
replace(`return [...byName.values()].sort((a, b) =>
    artistSearchScore(b.name, query) - artistSearchScore(a.name, query) || b.popularity - a.popularity
  );`, `return sortByNumericRank([...byName.values()],
    artist => artistSearchScore(artist.name, query), artist => Number(artist.popularity));`);
replace('return Array.from(groups, ([name, list]) => {\n      const entries = mergeCatalogTracks(list).sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));',
  'const releases = Array.from(groups, ([name, list]) => {\n      const entries = sortTracksByPopularity(mergeCatalogTracks(list), "catalogue");');
replace('    }).sort((a, b) => b.tracks.length - a.tracks.length);',
  '    });\n    return sortByNumericRank(releases, release => release.tracks.length);');
fs.writeFileSync(file, source);
