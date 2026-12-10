"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let source = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Lyrics migration anchor missing: " + before);
  source = source.replace(before, after);
}
source = 'import { LyricsPanel } from "./lyrics.js";\n' + source;
replace('  "Очередь": { en: "Queue", uk: "Черга" },', `  "Очередь": { en: "Queue", uk: "Черга" },
  "Текст песни": { en: "Lyrics", uk: "Текст пісні" },
  "Загружаем текст…": { en: "Loading lyrics…", uk: "Завантажуємо текст…" },
  "Текст для этой записи не найден": { en: "Lyrics for this recording were not found", uk: "Текст для цього запису не знайдено" },
  "Инструментальный трек": { en: "Instrumental track", uk: "Інструментальний трек" },
  "Не удалось загрузить текст": { en: "Could not load lyrics", uk: "Не вдалося завантажити текст" },
  "Повторить загрузку": { en: "Try again", uk: "Спробувати ще раз" },`);
replace('function Player({ audioRef, onTogglePlay, onArtistClick }) {', `function Player({ audioRef, onTogglePlay, onArtistClick }) {
  const [lyricsOpen, setLyricsOpen] = reactExports.useState(false);
  const closeLyrics = reactExports.useCallback(() => setLyricsOpen(false), []);`);
const start = source.indexOf('function Player({');
const end = source.indexOf('const THEME_PRESETS', start);
if (start < 0 || end < 0) throw new Error('Player component missing');
const prefix = source.slice(0, start);
const suffix = source.slice(end);
source = source.slice(start, end);
replace('    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "player-right", children: [', `    lyricsOpen && current && jsxRuntimeExports.jsx(LyricsPanel, {
      React: reactExports, JSX: jsxRuntimeExports, track: current, progress, seek, onClose: closeLyrics, tr
    }, current.id),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "player-right", children: [
      current && jsxRuntimeExports.jsx("button", { type: "button", className: "icon-button" + (lyricsOpen ? " active" : ""),
        "aria-pressed": lyricsOpen, "aria-label": tr("Текст песни"), title: tr("Текст песни"),
        onClick: () => setLyricsOpen(open => !open), children: jsxRuntimeExports.jsx(MicVocal, { size: 16 }) }),`);
fs.writeFileSync(file, prefix + source + suffix);
const html = process.argv[3];
const page = fs.readFileSync(html, "utf8");
const headEnd = '</head>';
if (!page.includes(headEnd)) throw new Error('Renderer document head missing');
fs.writeFileSync(html, page.replace(headEnd, '  <link rel="stylesheet" href="./assets/lyrics.css">\n  </head>'));
