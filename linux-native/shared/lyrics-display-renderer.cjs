"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let source = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");

function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Lyrics display anchor missing: " + before);
  source = source.replace(before, after);
}

replace('import { LyricsPanel } from "./lyrics.js";', 'import { LyricsPanel, useLyricsDisplay } from "./lyrics.js";');
replace('  "Текст песни": { en: "Lyrics", uk: "Текст пісні" },', `  "Текст песни": { en: "Lyrics", uk: "Текст пісні" },
  "Текст на весь экран": { en: "Full-screen lyrics", uk: "Текст на весь екран" },
  "Свернуть текст": { en: "Collapse lyrics", uk: "Згорнути текст" },`);
replace(`  const [lyricsOpen, setLyricsOpen] = reactExports.useState(false);
  const closeLyrics = reactExports.useCallback(() => setLyricsOpen(false), []);`,
  `  const lyricsDisplay = useLyricsDisplay(reactExports);
  const lyricsOpen = lyricsDisplay.open;`);
replace('track: current, progress, seek, onClose: closeLyrics, tr', 'track: current, progress, seek, display: lyricsDisplay, tr');
replace('onClick: () => setLyricsOpen(open => !open), children: jsxRuntimeExports.jsx(MicVocal, { size: 16 })',
  'onClick: lyricsOpen ? lyricsDisplay.close : lyricsDisplay.show, children: jsxRuntimeExports.jsx(MicVocal, { size: 16 })');
fs.writeFileSync(file, source);
