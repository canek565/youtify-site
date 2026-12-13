"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let code = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function replace(before, after) {
  if (!code.includes(before)) throw new Error("Missing mix label anchor: " + before);
  code = code.replace(before, () => after);
}
replace('function Home({ onNavigate, onOpenArtist, onOpenTrackArtist, onOpenMix }) {',
  `function localizedMixName(mix, language) {
  const id = mix.id.replace(/^artist-queue:discovery-/, "");
  if (id === "supermix") return translateSource(language, "Мой супермикс");
  if (id === "archive") return translateSource(language, "Архивный микс");
  return mix.name;
}
function Home({ onNavigate, onOpenArtist, onOpenTrackArtist, onOpenMix }) {
  const mixLanguage = useStore(state => state.language);`);
replace('className: "artist-card-name", children: mix.name', 'className: "artist-card-name", children: localizedMixName(mix, mixLanguage)');
replace('function PlaylistView({ playlist, album, onBack, onOpenTrackArtist }) {',
  'function PlaylistView({ playlist, album, onBack, onOpenTrackArtist }) {\n  const mixLanguage = useStore(state => state.language);');
replace('jsxRuntimeExports.jsx("h1", { children: playlist.name })',
  'jsxRuntimeExports.jsx("h1", { children: playlist.automaticMix ? localizedMixName(playlist, mixLanguage) : playlist.name })');
fs.writeFileSync(file, code);
