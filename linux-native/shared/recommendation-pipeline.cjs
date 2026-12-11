"use strict";

const fs = require("node:fs");
const [backendFile, bundle] = process.argv.slice(2);
function replace(source, before, after) {
  if (source.split(before).length !== 2) throw new Error("Missing recommendations anchor " + before);
  return source.replace(before, after);
}
let backend = fs.readFileSync(backendFile, "utf8").replaceAll("\r\n", "\n");
backend = replace(backend, 'async function getRecommendations(names) {',
  'const { selectCatalogRecommendations } = require("../recommendation-catalog.cjs");\n' +
  'async function getRecommendations(names) {');
backend = replace(backend, '  const unique = Array.from(new Set(names.map((name) => name.trim()).filter(Boolean))).slice(0, 8);',
  '  const unique = selectCatalogRecommendations(names.map(name => name.trim()).filter(Boolean), name => name, 8);');
const start = backend.indexOf("  const trackMap", backend.indexOf("async function getRecommendations"));
const end = backend.indexOf("\n}\n", start);
if (start < 0 || end < 0) throw new Error("Missing recommendation result merge");
backend = backend.slice(0, start) + [
  '  const sources = bundles.flatMap(bundle => bundle.status === "fulfilled" && bundle.value ? [bundle.value] : []);',
  '  return {',
  '    tracks: selectCatalogRecommendations(sources.flatMap(bundle => bundle.tracks),',
  '      track => track.title.toLowerCase().trim() + "|" + track.artist.toLowerCase().trim(), 60),',
  '    artists: selectCatalogRecommendations(sources.flatMap(bundle => bundle.artists),',
  '      artist => artist.name.toLowerCase().replace(/^the\\s+/, "").trim(), 16)',
  '  };'
].join("\n") + backend.slice(end);
let renderer = fs.readFileSync(bundle, "utf8").replaceAll("\r\n", "\n");
renderer = replace(renderer, "import { groupCatalogRecordings,", "import { pickRecommendationItems, groupCatalogRecordings,");
renderer = replace(renderer, '  return selectDistinctLibraryItems([], names, name => name);',
  '  return pickRecommendationItems(names, name => name, names.length);');
const homeStart = renderer.indexOf("      const candidates = [...filterLive(first.tracks,");
const homeEnd = renderer.indexOf("\n      playsSinceMix", homeStart);
if (homeStart < 0 || homeEnd < 0) throw new Error("Missing home mix");
renderer = renderer.slice(0, homeStart) + [
  '      const candidates = [...first.tracks, ...second.tracks];',
  '      const homeMix = pickRecommendationItems(candidates,',
  '        track => track.title.toLowerCase().trim() + "|" + track.artist.toLowerCase().trim(), 12,',
  '        { allowed: track => allowLive || !isLiveTrack(track), shuffle: "after" });',
  '      set({ homeMix });'
].join("\n") + renderer.slice(homeEnd);
renderer = replace(renderer,
  'const names = selectDistinctLibraryItems([], state.playlistTracks.map(track => canonicalArtist(track.artist)).filter(Boolean), name => name, 8);',
  'const names = pickRecommendationItems(state.playlistTracks.map(track => canonicalArtist(track.artist)).filter(Boolean), name => name, 8);');
renderer = replace(renderer, 'shuffleTracks(bundle.artists).slice(0, 3).map(artist => artist.name)',
  'pickRecommendationItems(bundle.artists, (_, index) => index, 3, { shuffle: "before" }).map(artist => artist.name)');
renderer = replace(renderer, [
  '      const candidates = filterLive([...recommendations, ...latest.homeMix, ...(latest.recommendations?.tracks || [])], latest.config.allowLiveVersions);',
  '      const fresh = selectDistinctLibraryItems(existing, shuffleTracks(candidates), playlistTrackIdentity, 8);'
].join("\n"), [
  '      const candidates = [...recommendations, ...latest.homeMix, ...(latest.recommendations?.tracks || [])];',
  '      const fresh = pickRecommendationItems(candidates, playlistTrackIdentity, 8, {',
  '        excluded: new Set(existing.map(playlistTrackIdentity)),',
  '        allowed: track => latest.config.allowLiveVersions || !isLiveTrack(track), shuffle: "before"',
  '      });'
].join("\n"));
fs.writeFileSync(backendFile, backend);
fs.writeFileSync(bundle, renderer);
