"use strict";

const fs = require("node:fs");
const [backend, renderer] = process.argv.slice(2);

function edit(file, replacements) {
  let code = fs.readFileSync(file, "utf8");
  for (const [anchor, replacement] of replacements) {
    if (code.includes(replacement)) continue;
    if (!code.includes(anchor)) throw new Error("Missing SoundCloud artist anchor: " + anchor);
    code = code.replace(anchor, () => replacement);
  }
  fs.writeFileSync(file, code);
}

edit(backend, [[
  'if (forPlayback === "soundcloud" || forPlayback === "soundcloud-official")',
  'if (forPlayback === "soundcloud-artist") return require("../soundcloud-catalog.cjs").listSoundCloudArtist(query);\n    if (forPlayback === "soundcloud" || forPlayback === "soundcloud-official")'
]]);

edit(renderer, [
  ['toggleLibrarySubscription(followed, { id, name, artwork, popularity, trackIds, externalUrl }, sameSubscription)', `toggleLibrarySubscription(followed, {
      id, name, artwork, popularity, trackIds, externalUrl,
      source: artist.source, soundCloudAccount: artist.soundCloudAccount, seedTrack: artist.seedTrack
    }, sameSubscription)`],
  ['function sameSubscription(first, second) {', `function sameSubscription(first, second) {
  if (first.id?.startsWith("artist:sc:") || second.id?.startsWith("artist:sc:")) return first.id === second.id;`],
  ['    if (artist.artwork) return;', '    if (artist.artwork || artist.source === "soundcloud") return;'],
  ['loadArtistTracks: async (artist) => {', `loadArtistTracks: async (artist) => {
    if (artist.source === "soundcloud" && artist.soundCloudAccount) {
      const catalog = await api.searchSongs(artist.soundCloudAccount, "soundcloud-artist").catch(() => []);
      const tracks = [...new Map([artist.seedTrack, ...catalog].filter(Boolean).map(track => [track.id, track])).values()];
      return { tracks, releaseTracks: [] };
    }`],
  ['      navigate("artist");\n    };\n    const name = trackArtistProfileName(track);', `      navigate("artist");
    };
    if (track.platform === "soundcloud") {
      let url;
      try { url = new URL(track.soundCloudUrl || track.externalUrl); } catch {}
      const account = url?.protocol === "https:" && url.hostname === "soundcloud.com"
        ? url.pathname.match(/^\\/([a-z0-9_-]+)\\/[^/]+\\/?$/i)?.[1] : null;
      if (account) {
        showArtist({
          id: "artist:sc:" + account, name: track.artist || account,
          source: "soundcloud", soundCloudAccount: account,
          externalUrl: "https://soundcloud.com/" + account,
          artwork: track.artistArtwork || "", seedTrack: track
        });
        return;
      }
    }
    const name = trackArtistProfileName(track);`],
  ['tr("На YouTube Music")\n', 'artist.source === "soundcloud" ? "SoundCloud" : tr("На YouTube Music")\n']
]);
