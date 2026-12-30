"use strict";

const fs = require("node:fs");
const path = require("node:path");
const source = path.resolve(process.argv[2] || "");
const version = process.argv[3];
if (!/^\d+\.\d+\.\d+(?:\.\d+)?$/.test(version || "")) throw new Error("Expected a shared or Linux-only version.");
const root = path.resolve(__dirname, "..");
const runtime = path.join(root, "runtime");
const renderer = path.join(root, "renderer");
const read = file => fs.readFileSync(file, "utf8");
const write = (file, data) => fs.writeFileSync(file, data);
function replace(text, old, replacement) {
  if (text.split(old).length !== 2) throw new Error("Unexpected input: " + old);
  return text.replace(old, replacement);
}
fs.mkdirSync(path.join(runtime, "out"), { recursive: true });
fs.copyFileSync(path.join(root, "shared", "track-engine.cjs"), path.join(runtime, "out", "track-engine.cjs"));
fs.copyFileSync(path.join(root, "shared", "recommendation-catalog.cjs"), path.join(runtime, "out", "recommendation-catalog.cjs"));
for (const file of ["audio-format.cjs", "audio-requests.cjs", "audio-worker.js", "audio-worker.py", "recording.js"]) {
  const shared = file === "audio-format.cjs" ? path.join(root, "shared", file) : null;
  fs.copyFileSync(shared && fs.existsSync(shared) ? shared : path.join(source, "out", file), path.join(runtime, "out", file));
}
fs.cpSync(path.join(source, "out", "main"), path.join(runtime, "out", "main"), { recursive: true });
const recordingsFile = path.join(runtime, "out", "recording.js");
write(recordingsFile, replace(read(recordingsFile), 'const publishedRecordings = [', `const publishedRecordings = [
  { youtubeId: "eABJky64_PU", title: "Fuck", artist: "Oliver Tree", album: "Fuck", durationMs: 154728, queries: ["Oliver Tree"], titles: ["Fuck", "F**k"], audio: true },`));
fs.cpSync(path.join(source, "out", "renderer"), renderer, { recursive: true });
for (const file of ["track-ranker.js", "track-selection.wasm", "lyrics.js", "lyrics.css", "motion.css"]) {
  const shared = path.join(root, "shared", file);
  if (fs.existsSync(shared)) fs.copyFileSync(shared, path.join(renderer, "assets", file));
}
fs.mkdirSync(path.join(runtime, "out", "renderer", "assets"), { recursive: true });
fs.copyFileSync(path.join(renderer, "assets", "track-selection.wasm"), path.join(runtime, "out", "renderer", "assets", "track-selection.wasm"));
fs.copyFileSync(path.join(root, "desktop.cjs"), path.join(runtime, "desktop.cjs"));
write(path.join(runtime, "package.json"), JSON.stringify({ name: "youtify-linux", version }, null, 2) + "\n");
write(path.join(runtime, "out", "backend.js"), 'module.exports = require("../desktop.cjs");\n');

const backendFile = path.join(runtime, "out", "main", "index.js");
let backend = read(backendFile);
backend = replace(backend, 'const node = path.join(desktop.app.getAppPath(), "electron-node.sh");', 'const node = process.execPath;');
backend = replace(backend, '      env: { ...process.env, YOUTIFY_ELECTRON_EXECUTABLE: process.execPath }', '      env: process.env');
backend = replace(backend, 'return stream ? "youtify://app/stream" + new URL(stream).search : null;', 'return stream;');
write(backendFile, backend);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "audio-probe-renderer.cjs"), backendFile]);

let updater = read(path.join(source, "update.js"));
updater = replace(updater, 'const { app, BrowserWindow } = require("electron");', 'const { app, askHost, emit } = require("./desktop.cjs");');
updater = replace(updater, '  for (const window of BrowserWindow.getAllWindows()) window.webContents.send("update:progress", value);',
  '  emit("update:progress", value);');
updater = replace(updater, '    // Wait for this process to release Electron\'s single-instance lock before relaunch.',
  '    // Wait for the native window to exit before relaunching.');
updater = replace(updater, 'String(process.pid), launcher]', 'process.env.YOUTIFY_NATIVE_PID, launcher]');
updater = replace(updater, '    app.quit();', '    void askHost("quitForUpdate", null);');
write(path.join(runtime, "update-native.cjs"), updater);

const bridge = `const callbacks = new Map();
const ipcRenderer = {
  invoke: (name, ...args) => window.__TAURI__.core.invoke("invoke_backend", { name, args }),
  on(name, callback) {
    const key = name.replaceAll(":", "-");
    const dispose = window.__TAURI__.event.listen(key, event => callback(null, event.payload));
    callbacks.set(callback, dispose);
  },
  removeListener(_name, callback) {
    callbacks.get(callback)?.then(unlisten => unlisten());
    callbacks.delete(callback);
  }
};
function exposeInMainWorld(name, api) {
  Object.defineProperty(window, name, { value: Object.freeze(api) });
}`;
let preload = read(path.join(source, "preload.js"));
preload = replace(preload, 'const electron = require("electron");', bridge);
preload = replace(preload, 'electron.contextBridge.exposeInMainWorld("api", api);', 'exposeInMainWorld("api", api);');
preload = preload.replaceAll("electron.ipcRenderer", "ipcRenderer");
write(path.join(renderer, "native-bridge.js"), preload);
const html = path.join(renderer, "index.html");
write(html, replace(read(html).replace("connect-src 'self' https: http: wss:", "connect-src 'self' https: http: wss: ipc:"), '    <script type="module"', '    <script src="./native-bridge.js"></script>\n    <script type="module"'));

const bundle = path.join(renderer, "assets", "index-Be2QB7rW.js");
let code = read(bundle);
const begin = code.indexOf('    if (source.url.startsWith("http://127.0.0.1:")');
const end = code.indexOf('    streamCache.delete(source.trackKey);', begin);
if (begin < 0 || end < 0) throw new Error("Missing legacy media fallback");
code = code.slice(0, begin) + code.slice(end);
write(bundle, code);
const queuePatch = path.join(root, "shared", "queue-renderer.cjs");
if (fs.existsSync(queuePatch)) {
  const styles = path.join(renderer, "assets", "index-BNFnkNWZ.css");
  require("node:child_process").execFileSync(process.execPath, [queuePatch, bundle, styles]);
}
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "popularity-renderer.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "collection-renderer.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "playback-queue-renderer.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "lyrics-renderer.cjs"), bundle, html]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "player-controls.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "catalog-order-renderer.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "lyrics-display-renderer.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "sidebar-motion-renderer.cjs"), bundle, html]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "widget-recovery-renderer.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "queue-recovery-renderer.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "player-navigation-renderer.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "library-operations-renderer.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "library-discovery-renderer.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "search-history-renderer.cjs"), bundle, recordingsFile]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "recording-renderer.cjs"), recordingsFile]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "playback-startup.cjs"), backendFile, bundle, "linux"]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "cold-start.cjs"), backendFile, bundle, path.join(renderer, "native-bridge.js"), "linux"]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "catalog-sources.cjs"), bundle, "linux"]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "search-features.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "artist-profiles.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "artist-releases.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "queue-navigation.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "catalog-merging.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "recording-policy.cjs"), recordingsFile, "linux"]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "recommendation-pipeline.cjs"), backendFile, bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "profile-backup-rust.cjs"), path.join(renderer, "assets", "profile-backup.js")]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "library-edits.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "playback-controller.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "home-discovery.cjs"), backendFile, bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "mix-playlists.cjs"), backendFile, bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "recording-resolution.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "audio-transport.cjs"), backendFile, "linux"]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "playback-integration.cjs"), backendFile, bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "official-source-fallback.cjs"), backendFile, bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "soundcloud-search.cjs"), backendFile, bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "soundcloud-artists.cjs"), backendFile, bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "soundcloud-source-display.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "audio-first-byte.cjs"), backendFile, "linux"]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "playback-audio-reopen.cjs"), backendFile, "linux"]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "playback-startup-recovery.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "studio-startup.cjs"), backendFile, bundle, "linux"]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "audio-initial-range.cjs"), backendFile, "linux"]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "profile-export-native.cjs"), backendFile]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "profile-import-native.cjs"), backendFile, bundle, path.join(renderer, "native-bridge.js")]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "local-storage-native.cjs"), backendFile]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "protected-storage-native.cjs"), backendFile]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "account-operations-native.cjs"), backendFile]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "deezer-catalog-native.cjs"), backendFile]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "spotify-catalog-native.cjs"), backendFile]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "spotify-http-native.cjs"), backendFile]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "lyrics-native.cjs"), backendFile, path.join(renderer, "native-bridge.js")]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "deezer-http-native.cjs"), backendFile]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "soundcloud-artist-native.cjs"), backendFile]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "song-catalog-recovery.cjs"), backendFile]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "mp3-integration.cjs"), backendFile, bundle, path.join(renderer, "native-bridge.js")]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "renderer-locales.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "mix-label-locales.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "studio-metadata-recovery.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "soundcloud-startup-recovery.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "current-track-download.cjs"), backendFile, bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "soundcloud-full-artist.cjs"), bundle]);
require("node:child_process").execFileSync(process.execPath, [path.join(root, "shared", "soundcloud-preference.cjs"), bundle]);
const sessionModule = "player-session.cjs";
fs.copyFileSync(path.join(root, "scripts", sessionModule), path.join(runtime, "out", sessionModule));
let fastPlayer = read(backendFile);
const sessionStart = fastPlayer.indexOf("let directVisitor;");
const sessionEnd = fastPlayer.indexOf("async function resolveDirectPlayerStream", sessionStart);
if (sessionStart < 0 || sessionEnd < sessionStart) throw Error("Missing player session");
fastPlayer = fastPlayer.slice(0, sessionStart) +
  'const playerSession = require("../player-session.cjs")(fetch, directPlayerUserAgent);\nfunction getDirectVisitor() { return playerSession().visitor; }\n' +
  fastPlayer.slice(sessionEnd);
fastPlayer = replace(fastPlayer, fastPlayer.slice(fastPlayer.indexOf("async function loadApiKey()"), fastPlayer.indexOf("function context()", fastPlayer.indexOf("async function loadApiKey()"))),
  "async function loadApiKey() { return apiKey = (await playerSession().key) || FALLBACK_KEY; }\n");
fastPlayer = replace(fastPlayer, "setTimeout(resolve, 550)", "setTimeout(resolve, 120)");
fastPlayer = replace(fastPlayer, "const preferNode = true;", 'const preferNode = Boolean(range && !range.startsWith("bytes=0-"));');
write(backendFile, fastPlayer);
function linuxArtwork(track, size, eager = false) {
  const original = track.artwork;
  let small = original;
  if (/^https:\/\/cdn-images-\d+\.dzcdn\.net\//i.test(original)) {
    small = original.replace(/\/\d+x\d+(?=-)/, size <= 128 ? "/250x250" : "/500x500");
  } else if (/^https:\/\/lh\d+\.googleusercontent\.com\//i.test(original) || /^https:\/\/lh\d+\.ggpht\.com\//i.test(original)) {
    small = original.replace(/=w\d+-h\d+/, "=w" + size + "-h" + size);
  } else if (size <= 128 && /^https:\/\/i\d*\.sndcdn\.com\//i.test(original)) {
    small = original.replace(/-t500x500\.jpg$/, "-large.jpg");
  }
  const fallback = /^[\w-]{11}$/.test(track.youtubeId || "") ? "https://i.ytimg.com/vi/" + track.youtubeId + "/hqdefault.jpg" : "";
  const choices = [...new Set([small, original, fallback].filter(Boolean))];
  return {
    src: choices[0], decoding: "async", loading: eager ? "eager" : "lazy",
    onError(event) {
      const image = event.currentTarget;
      const index = choices.indexOf(image.getAttribute("src"));
      if (index >= 0 && choices[index + 1]) image.src = choices[index + 1];
    }
  };
}
let artworkUI = read(bundle);
const coverToken = 'src: track.artwork, alt: "", loading: "lazy"';
if (artworkUI.split(coverToken).length !== 4) throw Error("Track artwork layout changed");
let coverIndex = 0;
artworkUI = artworkUI.replaceAll(coverToken, () => ++coverIndex === 3
  ? '...linuxArtwork(track, 128, index < 12), alt: ""'
  : '...linuxArtwork(track, 400), alt: ""');
artworkUI = replace(artworkUI, 'src: current.artwork, alt: ""', '...linuxArtwork(current, 128, true), alt: ""');
const heroStart = artworkUI.indexOf('jsxRuntimeExports.jsx("div", { className: "playlist-cover large",');
const heroEnd = artworkUI.indexOf("\n", heroStart);
if (heroStart < 0) throw Error("Missing playlist artwork");
const hero = `playlist.cover || tracks.some(t => t.artwork)
  ? jsxRuntimeExports.jsx("img", {
      className: "playlist-cover large", alt: "", loading: "eager",
      style: {display:"block",objectFit:"cover",animation:"none"},
      src: playlist.cover || tracks.find(t => t.artwork).artwork,
      onError: event => {
        const image = event.currentTarget;
        const sources = [...new Set([playlist.cover, ...tracks.map(t => t.artwork)].filter(Boolean))].slice(0, 4);
        const index = sources.indexOf(image.getAttribute("src"));
        if (index >= 0 && sources[index + 1]) image.src = sources[index + 1];
      }
    }, playlist.id)
  : jsxRuntimeExports.jsx("div", {className:"playlist-cover large",children:jsxRuntimeExports.jsx(Music2,{size:48})}),`;
artworkUI = artworkUI.slice(0, heroStart) + hero + artworkUI.slice(heroEnd);
const rowImage = artworkUI.split("\n").find(line=>line.includes('className: "track-artwork"') && line.includes("linuxArtwork(track"));
if (!rowImage) throw Error("Missing track row artwork");
artworkUI = replace(artworkUI, rowImage, '          jsxRuntimeExports.jsx(LinuxTrackArtwork,{track,index}),');
const cardImage = artworkUI.split("\n").find(line=>line.includes("linuxArtwork(track, 400)") && line.includes("size: 26"));
if (!cardImage) throw Error("Missing search card artwork");
artworkUI = replace(artworkUI, cardImage, '            jsxRuntimeExports.jsx(LinuxTrackArtwork,{track,card:true}),');
write(bundle, artworkUI + "\n" + linuxArtwork.toString() + "\n" + read(path.join(root,"scripts","row-artwork.js")));
fs.copyFileSync(path.join(root,"scripts","cover-fetch.cjs"),path.join(runtime,"out","cover-fetch.cjs"));
const bridgePath=path.join(renderer,"native-bridge.js");
write(bridgePath,replace(read(bridgePath),'  appVersion: () => ipcRenderer.invoke("app:version")','  coverBytes: url => ipcRenderer.invoke("artwork:bytes",url),\n  appVersion: () => ipcRenderer.invoke("app:version")'));
write(backendFile,replace(read(backendFile),'  desktop.ipcMain.handle("audio:timing",','  desktop.ipcMain.handle("artwork:bytes",(_event,url)=>require("../cover-fetch.cjs")(url));\n  desktop.ipcMain.handle("audio:timing",'));
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","source-control.cjs"),bundle]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","artist-spelling.cjs"),bundle]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","transcribe-integration.cjs"),backendFile,path.join(renderer,"native-bridge.js"),bundle]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","theme-compilation.cjs"),recordingsFile,path.join(renderer,"native-bridge.js"),bundle]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","instant-presence.cjs"),bundle]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","guest-version.cjs"),bundle,recordingsFile,path.join(renderer,"native-bridge.js")]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","rust-guests.cjs"),bundle,recordingsFile,path.join(renderer,"native-bridge.js")]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","recording-pair.cjs"),bundle,recordingsFile,path.join(renderer,"native-bridge.js")]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","row-sources.cjs"),bundle]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","remaster.cjs"),recordingsFile,path.join(renderer,"native-bridge.js")]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","compilation-match.cjs"),bundle,recordingsFile,path.join(renderer,"native-bridge.js")]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","performer-credits.cjs"),bundle]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","source-metadata.cjs"),recordingsFile,path.join(renderer,"native-bridge.js")]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","install-catalog.cjs"),backendFile]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","genre-discovery.cjs"),bundle]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","install-extract.cjs"),backendFile]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","install-pipeline.cjs"),backendFile]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","install-profiles.cjs"),backendFile]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","install-youtube-http.cjs"),backendFile]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","install-discord.cjs"),backendFile]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","install-settings.cjs"),backendFile]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","youtube-edition.cjs"),bundle,recordingsFile,path.join(renderer,"native-bridge.js")]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","mix-variety.cjs"),bundle]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","multi-credit.cjs"),bundle,recordingsFile,path.join(renderer,"native-bridge.js")]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","album-info.cjs"),bundle]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","clean-fallback.cjs"),bundle,recordingsFile]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","rust-edition.cjs"),bundle,recordingsFile,path.join(renderer,"native-bridge.js")]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","rust-history.cjs"),bundle]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","rust-artist-search.cjs"),bundle]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","resource-use.cjs"),bundle,path.join(runtime,"out","audio-worker.js")]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","player-caption.cjs"),bundle]);
fs.copyFileSync(path.join(root,"shared","audio-requests.cjs"),path.join(runtime,"out","audio-requests.cjs"));
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","playback-cost.cjs"),bundle,path.join(runtime,"out","audio-worker.js")]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","compact-player.cjs"),bundle]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","quick-start.cjs"),bundle,backendFile]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","studio-start.cjs"),bundle,backendFile,path.join(runtime,"out","recording.js"),path.join(renderer,"native-bridge.js")]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","studio-index.cjs"),path.join(runtime,"out","recording.js"),path.join(renderer,"native-bridge.js")]);


const playerCss=path.join(renderer,"assets","index-BNFnkNWZ.css");
fs.writeFileSync(playerCss,fs.readFileSync(playerCss,"utf8").replace(".player-artist-button:hover {","button.player-artist-button:hover, button.player-artist-button:focus-visible { text-decoration:underline; color:var(--green)!important;"));
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","player150.cjs"),bundle,backendFile]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","follow-track.cjs"),bundle]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","render-speed.cjs"),bundle]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","navigation150.cjs"),bundle]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","release151.cjs"),path.join(runtime,"out")]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","profile152.cjs"),path.join(runtime,"out","soundcloud-catalog.cjs")]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","studio152.cjs"),bundle,recordingsFile]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","motion-setting.cjs"),bundle]);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","artist-entry.cjs"),bundle]);

require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","soundcloud-cards.cjs"),bundle]);

require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","exact-upload.cjs"),backendFile,recordingsFile]);

require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","row-cover.cjs"),bundle]);

require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","artist-covers.cjs"),bundle]);

require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","sc-search-view.cjs"),bundle]);

require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","title-results.cjs"),bundle]);

require("node:child_process").execFileSync(process.execPath,[path.join(root,"shared","audio-catalog-only.cjs"),bundle]);
require("../shared/linux200.cjs")(bundle,html,playerCss);

{const hook="desktop.ipcMain.handle(\"search:youtube\", async (_event, query, includePublished) => {";function backend(s){if(!s.includes(hook))throw Error("hook");return s.replace(hook,hook+'\n    if(includePublished==="clips"&&typeof query==="string"&&query.trim()&&query.length<=300)return searchGenericYouTube(query);')};fs.writeFileSync(backendFile,backend(fs.readFileSync(backendFile,"utf8")));}

require("../shared/startup208.cjs")(bundle,backendFile);

require("../shared/catalog210.cjs")(bundle);

require("../shared/removal.cjs")(bundle);

require("../shared/editor.cjs")(bundle);

require("../shared/profiles213.cjs")(bundle);

require("../shared/profile-menu.cjs")(bundle);

require("../shared/track-menu.cjs")(bundle);

require("../shared/finder.cjs")(bundle);

require("../shared/queue217.cjs")(bundle);

require("../shared/update-profile.cjs")(bundle);

require("../shared/save-selected.cjs")(bundle);
require("node:child_process").execFileSync(process.execPath,[path.join(root,"scripts","playback-limit.cjs"),bundle]);
