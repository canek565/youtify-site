"use strict";

const fs = require("node:fs");
const [backend, bridge] = process.argv.slice(2);
const anchor = '  desktop.ipcMain.handle("search:spotify",';
const source = fs.readFileSync(backend, "utf8");
if (!source.includes(anchor)) throw new Error("Missing lyrics IPC insertion point");
fs.writeFileSync(backend, source.replace(anchor, `  desktop.ipcMain.handle("lyrics:search", async (_event, parameters) => {
    if (Date.now() < lyricsRetryAfter) return { status: "limited" };
    const result = await runNativeCatalog(["--lyrics-catalog"], parameters ?? {});
    if (result.status === "limited") lyricsRetryAfter = Date.now() + result.retryAfter * 1000;
    return result;
  });
` + anchor).replace('function registerIpc() {', 'let lyricsRetryAfter = 0;\nfunction registerIpc() {'));
const browser = fs.readFileSync(bridge, "utf8");
const match = browser.match(/(\s*)getRecommendations:.*?(electron\.ipcRenderer|ipcRenderer)\.invoke/);
if (!match) throw new Error("Missing lyrics renderer bridge insertion point");
fs.writeFileSync(bridge, browser.replace(match[0], () =>
  match[1] + 'searchLyrics: parameters => ' + match[2] + '.invoke("lyrics:search", parameters),' + match[0]));
