"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const binary = path.resolve(process.argv[2]);
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "youtify-soundcloud-test-"));
const curl = `#!/usr/bin/env node
const fs = require("node:fs");
const config = fs.readFileSync(0, "utf8");
const url = new URL(/^url = "([^"]+)"$/m.exec(config)[1]);
const user = { id: 17, permalink: "nirvana", username: "Nirvana", avatar_url: "https://i1.sndcdn.com/artist.jpg" };
const row = (title, slug, extra) => ({ title, permalink_url: "https://soundcloud.com/nirvana/" + slug, user, ...extra });
const send = (body, status = 200, location = "") => process.stdout.write(
  "HTTP/1.1 " + status + " Fixture\\r\\n" + (location ? "Location: " + location + "\\r\\n" : "") + "\\r\\n" +
  (typeof body === "string" ? body : JSON.stringify(body))
);
if (url.hostname === "on.soundcloud.com") send("", 302, "https://soundcloud.com/nirvana/lithium");
else if (url.pathname === "/nirvana/tracks" || url.pathname === "/nirvana/popular-tracks") {
  const data = [{ hydratable: "user", data: user }, { hydratable: "apiClient", data: { id: "fixture-client-id" } }];
  send("<script>window.__sc_hydration = " + JSON.stringify(data) + ";</script>");
} else if (url.hostname === "api-v2.soundcloud.com" && url.pathname === "/users/17/tracks") {
  if (url.searchParams.get("client_id") !== "fixture-client-id") throw Error("Client ID missing");
  const offset = url.searchParams.get("offset") || "0";
  const next = value => "https://api-v2.soundcloud.com/users/17/tracks?offset=" + value;
  if (offset === "0") send({ collection: [row("Lithium", "lithium")], next_href: next(50) });
  else if (offset === "50") send({ collection: [], next_href: next(100) });
  else send({
    collection: [row("Heart-Shaped Box", "heart-shaped-box", { playback_count: 9 }),
      row("Unavailable", "unavailable", { access: "blocked" }),
      row("Wrong account", "other", { user: { ...user, id: 21 } }), row("Lithium", "lithium")],
    next_href: next(100)
  });
} else if (url.pathname === "/search/sounds") {
  send('<noscript><h2><a href="/cover/midnight-city">Cover</a></h2>' +
    '<h2><a href="/m83/midnight-city">Midnight City</a></h2>' +
    '<h2><a href="/m83/midnight-city?ref=duplicate">Duplicate</a></h2>' +
    '<h2><a href="/m83/sets/album">Album</a></h2></noscript>');
} else if (url.pathname === "/oembed") {
  const link = new URL(url.searchParams.get("url"));
  const artist = link.pathname.startsWith("/m83/") ? "M83" : link.pathname.startsWith("/cover/") ? "Cover artist" : "Nirvana";
  const title = artist === "Nirvana" ? "Lithium" : "Midnight City";
  send({ provider_name: "SoundCloud", title: title + " by " + artist, author_name: artist });
} else if (url.hostname === "api.soundcloud.com" && config.includes("Authorization: OAuth fixture-token")) {
  send([row("Lithium", "lithium", { user: { ...user, verified: true } })]);
} else send("", 404);
`;
try {
  fs.writeFileSync(path.join(directory, "curl"), curl, { mode: 0o700 });
  const env = { ...process.env, PATH: directory + path.delimiter + process.env.PATH };
  delete env.YOUTIFY_SOUNDCLOUD_ACCESS_TOKEN;
  function run(input, extra = {}) {
    const result = spawnSync(binary, ["--soundcloud-catalog"], {
      input: JSON.stringify(input), encoding: "utf8", timeout: 15000, env: { ...env, ...extra }
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  }
  const artist = run({ mode: "artist", query: "nirvana" });
  assert.deepEqual(artist.map(item => item.title), ["Heart-Shaped Box", "Lithium"]);
  assert.equal(artist.every(item => item.artistArtwork === "https://i1.sndcdn.com/artist.jpg"), true);
  assert.deepEqual(run({ mode: "search", query: "M83 Midnight City" }).map(item => item.artist), ["M83", "Cover artist"]);
  assert.deepEqual(run({ mode: "search", query: "M83 Midnight City", official: true }), []);
  assert.equal(run({ mode: "search", query: "Nirvana", official: true }, { YOUTIFY_SOUNDCLOUD_ACCESS_TOKEN: "fixture-token" })[0].verifiedUploader, true);
  assert.equal(run({ mode: "search", query: "https://on.soundcloud.com/aAbBcC" })[0].title, "Lithium");
  console.log("SoundCloud native search, direct links, official API and paginated artist catalog verified.");
} finally {
  fs.rmSync(directory, { recursive: true, force: true });
}
