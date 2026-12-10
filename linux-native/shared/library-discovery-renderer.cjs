"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let source = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");

function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Library discovery anchor missing: " + before);
  source = source.replace(before, after);
}

replace('toggleLibraryFavorite, appendLibraryPage }',
  'toggleLibraryFavorite, appendLibraryPage, selectDistinctLibraryItems, matchesLibraryPhrase }');
replace('if (!title || ![title, artist + title, title + artist, album + title, title + album].includes(key)) continue;',
  'if (!matchesLibraryPhrase(key, title, artist, album)) continue;');
replace('return Array.from(new Set(names));', 'return selectDistinctLibraryItems([], names, name => name);');
replace('const names = [...new Set(state.playlistTracks.map(track => canonicalArtist(track.artist)).filter(Boolean))].slice(0, 8);',
  'const names = selectDistinctLibraryItems([], state.playlistTracks.map(track => canonicalArtist(track.artist)).filter(Boolean), name => name, 8);');
replace(`      const unique = /* @__PURE__ */ new Map();
      const allowLive = state.config.allowLiveVersions;
      for (const track of [...filterLive(first.tracks, allowLive), ...filterLive(second.tracks, allowLive)]) {
        const key = \`\${track.title.toLowerCase().trim()}|\${track.artist.toLowerCase().trim()}\`;
        if (!unique.has(key)) unique.set(key, track);
      }
      if (session !== profileSession) return;
      set({ homeMix: shuffleTracks(Array.from(unique.values())).slice(0, 12) });`,
  `      if (session !== profileSession) return;
      const allowLive = state.config.allowLiveVersions;
      const candidates = [...filterLive(first.tracks, allowLive), ...filterLive(second.tracks, allowLive)];
      const unique = selectDistinctLibraryItems([], candidates, track => \`\${track.title.toLowerCase().trim()}|\${track.artist.toLowerCase().trim()}\`);
      set({ homeMix: shuffleTracks(unique).slice(0, 12) });`);
replace(`      const existing = new Set([...latest.playlistTracks, ...latest.playlistRadio, ...latest.userData.recentTracks].map(playlistTrackIdentity));
      const candidates = filterLive([...recommendations, ...latest.homeMix, ...(latest.recommendations?.tracks || [])], latest.config.allowLiveVersions);
      const fresh = [];
      for (const track of shuffleTracks(candidates)) {
        const key = playlistTrackIdentity(track);
        if (existing.has(key)) continue;
        existing.add(key);
        fresh.push(track);
        if (fresh.length >= 8) break;
      }`, `      const existing = [...latest.playlistTracks, ...latest.playlistRadio, ...latest.userData.recentTracks];
      const candidates = filterLive([...recommendations, ...latest.homeMix, ...(latest.recommendations?.tracks || [])], latest.config.allowLiveVersions);
      const fresh = selectDistinctLibraryItems(existing, shuffleTracks(candidates), playlistTrackIdentity, 8);`);
fs.writeFileSync(file, source);
