"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let code = fs.readFileSync(file, "utf8");
function replace(before, after) {
  if (!code.includes(before)) throw new Error("Missing artist or download anchor: " + before);
  code = code.replace(before, () => after);
}
replace('const artwork = artist.artwork || (portrait?.artist === artist && portrait.url);',
  'const artwork = artist.artwork || (artist.source === "soundcloud" && tracks.find(track => track.artistArtwork)?.artistArtwork) || (portrait?.artist === artist && portrait.url);');
replace('setArtistTracks({ tracks: mergeCatalogTracks(found.tracks), releaseTracks: found.releaseTracks });',
  'setArtistTracks({ tracks: artist.source === "soundcloud" ? found.tracks : mergeCatalogTracks(found.tracks), releaseTracks: found.releaseTracks });');
replace('const visibleTracks = popularOpen || shuffled ? ordered : ordered.slice(0, VISIBLE_TRACKS);',
  'const visibleTracks = popularOpen || shuffled || artist.source === "soundcloud" ? ordered : ordered.slice(0, VISIBLE_TRACKS);');
replace('  const label = track ? tr("Скачать трек") : tr("Сохранить аудиофайл как MP3");',
  '  const label = busy && track ? tr("Скачивание трека…") : track ? tr("Скачать трек") : tr("Сохранить аудиофайл как MP3");');
replace('  "Скачать трек": {', `  "Скачивание трека…": { en: "Downloading track…", uk: "Завантаження треку…", de: "Titel wird heruntergeladen…", es: "Descargando canción…", pl: "Pobieranie utworu…" },
  "Скачать трек": {`);
fs.writeFileSync(file, code);
