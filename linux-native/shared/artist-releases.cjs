"use strict";

const fs = require("node:fs");
const bundle = process.argv[2];
let source = fs.readFileSync(bundle, "utf8").replaceAll("\r\n", "\n");
const start = source.indexOf("  const albums = reactExports.useMemo(() => {");
const end = source.indexOf("\n  const showRequestedAlbum", start);
if (start === -1 || end === -1) throw new Error("Missing release list anchors");
source = source.slice(0, start) + [
  '  const albums = reactExports.useMemo(() => {',
  '    const releases = groupReleaseTracks([...releaseTracks, ...tracks], trackAlbumName).map(([name, list]) =>',
  '      describeRelease(name, sortTracksByPopularity(mergeCatalogTracks(list), "catalogue")));',
  '    return sortByNumericRank(releases, release => release.tracks.length);',
  '  }, [tracks, releaseTracks]);',
  '  const { selectedRelease, fullAlbums, singles } = reactExports.useMemo(',
  '    () => partitionReleases(albums, selectedAlbum, albumNavigationKey), [albums, selectedAlbum]);'
].join("\n") + source.slice(end);
if (!source.includes("import { mergeArtistProfiles,")) throw new Error("Missing ranker import");
source = source.replace("import { mergeArtistProfiles,", "import { groupReleaseTracks, describeRelease, partitionReleases, mergeArtistProfiles,");
fs.writeFileSync(bundle, source);
