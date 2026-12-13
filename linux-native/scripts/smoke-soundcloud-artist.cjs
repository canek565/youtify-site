"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const binary = path.resolve(process.argv[3]);
const { listSoundCloudArtist } = require(path.resolve(process.argv[2]));
const user = { id: 17, permalink: "nirvana", username: "Nirvana", avatar_url: "https://i1.sndcdn.com/artist.jpg" };
const rows = [{ hydratable: "user", data: user }, { hydratable: "apiClient", data: { id: "fixture-client-id" } }];
const track = (title, slug, extra = {}) => ({ title, permalink_url: "https://soundcloud.com/nirvana/" + slug, user, ...extra });
const visited = [];
global.fetch = async value => {
  const url = new URL(value);
  if (url.origin === "https://soundcloud.com") {
    return new Response("<script>window.__sc_hydration = " + JSON.stringify(rows) + ";</script>");
  }
  assert.equal(url.origin, "https://api-v2.soundcloud.com");
  assert.equal(url.pathname, "/users/17/tracks");
  const offset = url.searchParams.get("offset") || "0";
  visited.push(offset);
  const next = value => "https://api-v2.soundcloud.com/users/17/tracks?offset=" + value;
  if (offset === "0") return Response.json({ collection: [track("Lithium", "lithium")], next_href: next(50) });
  if (offset === "50") return Response.json({ collection: [], next_href: next(100) });
  assert.equal(offset, "100");
  return Response.json({
    collection: [track("Heart-Shaped Box", "heart-shaped-box", { playback_count: 9 }),
      track("Unavailable", "unavailable", { access: "blocked" }),
      track("Wrong account", "other", { user: { ...user, id: 21 } }),
      track("Lithium", "lithium")],
    next_href: next(100)
  });
};
(async () => {
  const catalog = await listSoundCloudArtist("nirvana", async input => {
    const result = spawnSync(binary, ["--soundcloud-artist-catalog"], {
      input: JSON.stringify(input), encoding: "utf8", windowsHide: true
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  });
  assert.deepEqual(visited, ["0", "50", "100"]);
  assert.deepEqual(catalog.map(item => item.title), ["Heart-Shaped Box", "Lithium"]);
  assert.equal(catalog.every(item => item.artistArtwork === user.avatar_url), true);
  console.log("SoundCloud profile pagination, sparse pages, ownership and deduplication verified.");
})().catch(error => { console.error(error); process.exitCode = 1; });
