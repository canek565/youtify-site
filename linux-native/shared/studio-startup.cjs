"use strict";

const fs = require("node:fs");
const path = require("node:path");
const [backend, renderer, platform] = process.argv.slice(2);

function patch(file, before, after) {
  const code = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
  if (code.includes(after)) return;
  if (!code.includes(before)) throw new Error("Missing studio-startup anchor: " + before);
  fs.writeFileSync(file, code.replace(before, () => after));
}

patch(backend, `async function searchGenericYouTube(query) {
  const key = await getApiKey();
  const data = await requestJson(\`https://www.youtube.com/youtubei/v1/search?key=\${key}\`, "POST", {
    context: context(),
    query
  });`, `async function searchGenericYouTube(query) {
  const initialKey = apiKey || FALLBACK_KEY;
  const requestSearch = key => requestJson(\`https://www.youtube.com/youtubei/v1/search?key=\${key}\`, "POST", {
    context: context(),
    query
  });
  const data = await requestSearch(initialKey).catch(async error => {
    const key = await getApiKey();
    if (key === initialKey) throw error;
    return requestSearch(key);
  });`);

if (platform === "windows") {
  patch(renderer, `      () => firstPlayable(search(query).then(candidates => tryRanked(candidates, false)),
        () => api.searchStudio(query).catch(() => []).then(candidates => tryRanked(candidates, false)), recordingSearchDelay(1)),`,
  `      () => firstPlayable(api.searchStudio(query).catch(() => []).then(candidates => tryRanked(candidates, false)),
        () => search(query).then(candidates => tryRanked(candidates, false)), recordingSearchDelay(1)),`);
}

const catalogueFile = path.resolve(path.dirname(backend), "../recording.js");
const catalogue = fs.readFileSync(catalogueFile, "utf8");
const anchor = "const publishedRecordings = [";
if (!catalogue.includes(anchor)) throw new Error("Published recording catalogue missing");
if (!catalogue.includes("BRlMegyr6yc")) {
  fs.writeFileSync(catalogueFile, catalogue.replace(anchor, `${anchor}
  { youtubeId: "BRlMegyr6yc", title: "Shy Away", artist: "twenty one pilots", album: "Scaled And Icy", durationMs: 175000, queries: ["twenty one pilots", "Twenty Øne Piløts"], titles: ["Shy Away"], audio: true },
  { youtubeId: "rweZkvrfdnQ", title: "Shy Away", artist: "twenty one pilots", album: "Scaled And Icy", durationMs: 175000, queries: [], titles: ["Shy Away"], audio: true },
  { youtubeId: "2ru92T7Y5z0", title: "Blinding Lights", artist: "The Weeknd", album: "After Hours", durationMs: 202000, queries: ["The Weeknd", "Weeknd"], titles: ["Blinding Lights"], audio: true },
  { youtubeId: "BMbDh19y3q4", title: "Blinding Lights", artist: "The Weeknd", album: "After Hours", durationMs: 202000, queries: [], titles: ["Blinding Lights"], audio: true },`));
}
