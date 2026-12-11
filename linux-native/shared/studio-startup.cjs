"use strict";

const fs = require("node:fs");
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
