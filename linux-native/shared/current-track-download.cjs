"use strict";

const fs = require("node:fs");
const path = require("node:path");
const [backendFile, rendererFile] = process.argv.slice(2);
function edit(file, before, after) {
  const source = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
  if (!source.includes(before)) throw new Error("Missing current track export anchor: " + before);
  fs.writeFileSync(file, source.replace(before, () => after));
}
edit(backendFile,
  'require("../mp3-download.cjs").exportMp3(desktop.dialog, options)',
  'require("../mp3-download.cjs").exportMp3(desktop.dialog, options, port, async (url, signal, range) => { const target = urls.get(url.searchParams.get("key")); if (!target) throw new Error("unavailable"); const audio = await openLegacyAudioResponse(target, range, signal); return { status: audio.statusCode, headers: new Headers(audio.headers), body: audio }; })');
edit(rendererFile, 'function Mp3Button({ track, source, compact = false })',
  'function Mp3Button({ track, source, stream, compact = false })');
edit(rendererFile, '        local: !track, source, title: track ? track.artist + " - " + track.title : "",',
  '        local: !track, source, stream, title: track ? track.artist + " - " + track.title : "",');
edit(rendererFile, '        track: soundCloudRecording || current?.platform === "soundcloud" ? current : null,',
  `        track: current,
        stream: !soundCloudRecording && activeDownloadSource?.platform === "youtube" && !activeDownloadSource.isPreview
          ? activeDownloadSource.url : undefined,`);
edit(rendererFile, '  const lyricsOpen = lyricsDisplay.open;',
  '  const lyricsOpen = lyricsDisplay.open;\n  const activeDownloadSource = useStore(state => state.currentSource);');
edit(rendererFile, '  const label = track ? tr("Скачать MP3") : tr("Сохранить аудиофайл как MP3");',
  '  const label = track ? tr("Скачать трек") : tr("Сохранить аудиофайл как MP3");');
edit(rendererFile, '      if (result?.status === "saved") showToast(tr("MP3 сохранён: {0}", result.file));',
  '      if (result?.status === "saved") showToast(tr(result.format === "mp3" || !result.format ? "MP3 сохранён: {0}" : "Аудиофайл сохранён: {0}", result.file));');
edit(rendererFile, '      jsxRuntimeExports.jsx(Mp3Button, {\n        compact: true,',
  '      current && jsxRuntimeExports.jsx(Mp3Button, {\n        compact: true,');
edit(rendererFile, '        openLabel: tr("Выбери аудиофайл"), folderLabel: tr("Выбери папку для MP3")',
  '        openLabel: tr("Выбери аудиофайл"), folderLabel: tr(stream ? "Выбери папку для трека" : "Выбери папку для MP3")');
edit(rendererFile, '  "Скачать MP3": {', `  "Скачать трек": { en: "Download track", uk: "Завантажити трек", de: "Titel herunterladen", es: "Descargar canción", pl: "Pobierz utwór" },
  "Аудиофайл сохранён: {0}": { en: "Audio saved: {0}", uk: "Аудіофайл збережено: {0}", de: "Audiodatei gespeichert: {0}", es: "Audio guardado: {0}", pl: "Zapisano plik audio: {0}" },
  "Выбери папку для трека": { en: "Choose where to save the track", uk: "Вибери папку для треку", de: "Ordner für den Titel auswählen", es: "Elige dónde guardar la canción", pl: "Wybierz folder zapisu utworu" },
  "Скачать MP3": {`);
