"use strict";

const fs = require("node:fs");
const path = require("node:path");
const [backend, renderer, bridge] = process.argv.slice(2);

function patch(file, anchor, replacement) {
  const code = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
  if (code.includes(replacement)) return;
  if (!code.includes(anchor)) throw new Error("MP3 integration anchor missing: " + anchor);
  fs.writeFileSync(file, code.replace(anchor, () => replacement));
}

fs.copyFileSync(path.join(__dirname, "mp3-download.cjs"), path.resolve(path.dirname(backend), "../mp3-download.cjs"));
patch(backend, '  desktop.ipcMain.handle("profile:export",', `  desktop.ipcMain.handle("audio:export-mp3", (_event, options) => require("../mp3-download.cjs").exportMp3(desktop.dialog, options));
  desktop.ipcMain.handle("profile:export",`);
const transport = bridge.endsWith("native-bridge.js") ? "ipcRenderer" : "electron.ipcRenderer";
patch(bridge, "  saveProfileBackup:", '  exportMp3: options => ' + transport + '.invoke("audio:export-mp3", options),\n  saveProfileBackup:');
patch(renderer, "function Player({ audioRef, onTogglePlay, onArtistClick }) {", `function Mp3Button({ track, source }) {
  const [busy, setBusy] = reactExports.useState(false);
  const showToast = useStore(state => state.showToast);
  const label = track ? tr("Скачать MP3") : tr("Сохранить аудиофайл как MP3");
  const save = async () => {
    setBusy(true);
    try {
      const result = await api.exportMp3({
        local: !track, source, title: track ? track.artist + " - " + track.title : "",
        openLabel: tr("Выбери аудиофайл"), folderLabel: tr("Выбери папку для MP3")
      });
      if (result?.status === "saved") showToast(tr("MP3 сохранён: {0}", result.file));
      else if (result?.status === "encoder_missing") showToast(tr("Для преобразования в MP3 нужен FFmpeg"));
      else if (result?.status === "service_required") showToast(tr("Для загрузки нужен доступ к API SoundCloud"));
      else if (result?.status === "unavailable") showToast(tr("Оригинал этого трека недоступен для скачивания"));
      else if (result?.status !== "cancelled") showToast(tr("Не удалось сохранить MP3"));
    } catch { showToast(tr("Не удалось сохранить MP3")); }
    finally { setBusy(false); }
  };
  return jsxRuntimeExports.jsxs("button", {
    type: "button", title: label, "aria-label": label, "aria-busy": busy, disabled: busy,
    className: track ? "icon-button small" : "ghost-button",
    onClick: () => void save(),
    children: [jsxRuntimeExports.jsx(Download, { size: 16 }), track ? null : label]
  });
}
function Player({ audioRef, onTogglePlay, onArtistClick }) {`);
const playerHeart = '      current && /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [\n        /* @__PURE__ */ jsxRuntimeExports.jsx(\n          "button",\n          {\n            className: `icon-button small ${isLiked ? "liked" : ""}`,';
patch(renderer, playerHeart, playerHeart.replace('        /* @__PURE__ */ jsxRuntimeExports.jsx(', `        (soundCloudRecording || current.platform === "soundcloud") && jsxRuntimeExports.jsx(Mp3Button, {
          track: current, source: soundCloudRecording || current.soundCloudUrl || current.externalUrl
        }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(`));
const updates = `      /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { className: "settings-section", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "settings-title", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Download, { size: 17 }),
          tr("Обновления")`;
patch(renderer, updates, '      jsxRuntimeExports.jsx("section", { className: "settings-section", children: jsxRuntimeExports.jsx(Mp3Button, {}) }),\n' + updates);
patch(renderer, '  "Скачать профиль":', `  "Скачать MP3": { en: "Download MP3", uk: "Завантажити MP3" },
  "Сохранить аудиофайл как MP3": { en: "Save audio file as MP3", uk: "Зберегти аудіофайл як MP3" },
  "Выбери аудиофайл": { en: "Choose an audio file", uk: "Вибери аудіофайл" },
  "Выбери папку для MP3": { en: "Choose a folder for the MP3", uk: "Вибери папку для MP3" },
  "MP3 сохранён: {0}": { en: "MP3 saved: {0}", uk: "MP3 збережено: {0}" },
  "Для преобразования в MP3 нужен FFmpeg": { en: "FFmpeg is required for MP3 conversion", uk: "Для перетворення в MP3 потрібен FFmpeg" },
  "Для загрузки нужен доступ к API SoundCloud": { en: "Downloading requires SoundCloud API access", uk: "Для завантаження потрібен доступ до API SoundCloud" },
  "Оригинал этого трека недоступен для скачивания": { en: "The original track is unavailable to download", uk: "Оригінал треку недоступний для завантаження" },
  "Не удалось сохранить MP3": { en: "Could not save the MP3", uk: "Не вдалося зберегти MP3" },
  "Скачать профиль":`);
