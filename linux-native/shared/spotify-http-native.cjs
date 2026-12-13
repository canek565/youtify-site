"use strict";

const fs = require("node:fs");
const file = process.argv[2];
const source = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const start = source.indexOf("async function getAccessToken() {");
const end = source.indexOf("const DATA_DIR", start);
if (start < 0 || end < 0 || !source.slice(start, end).includes("async function testSpotify(")) {
  throw new Error("Missing Spotify request handlers");
}
const bridge = `function spotifyRequest(mode, config, query, offset, cachedToken) {
  const market = new Intl.Locale(Intl.DateTimeFormat().resolvedOptions().locale).region || "US";
  return runNativeCatalog(["--spotify-catalog"], {
    mode, query, offset, market, cachedToken,
    config: {
      spotifyEnabled: config?.spotifyEnabled === true,
      spotifyClientId: config?.spotifyClientId,
      spotifyClientSecret: config?.spotifyClientSecret
    }
  });
}
async function searchSpotify(query, offset = 0) {
  const config = getConfig();
  const cached = cachedToken;
  const reply = await spotifyRequest("search", config, String(query || ""), offset,
    cached?.config === config ? cached.token : undefined);
  if (getConfig() === config && (cachedToken === cached || (reply.token && reply.token.expiresAt > (cachedToken?.token.expiresAt || 0)))) {
    cachedToken = reply.token ? { config, token: reply.token } : null;
  }
  if (reply.error) throw new Error(reply.error);
  return reply.result;
}
async function testSpotify(config) {
  const reply = await spotifyRequest("test", config);
  if (reply.error) throw new Error(reply.error);
  return true;
}
`;
fs.writeFileSync(file, source.slice(0, start) + bridge + source.slice(end));
