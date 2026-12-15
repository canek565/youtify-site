"use strict";

const assert = require("node:assert/strict");
const { searchSoundCloud } = require(require("path").resolve(process.argv[2],"soundcloud-catalog.cjs"));

delete process.env.YOUTIFY_SOUNDCLOUD_ACCESS_TOKEN;
const requests = [];
globalThis.fetch = async (input, options) => {
  const url = new URL(input);
  assert.equal(url.origin, "https://soundcloud.com");
  assert.equal(options.redirect, "error");
  requests.push(url.pathname);
  if (url.pathname === "/search/sounds") {
    assert.equal(url.searchParams.get("q"), "M83 Midnight City");
    const html = `<h2><a href="/outside/unrelated">Outside search list</a></h2>
      <script>const example = '<noscript><h2><a href="/outside/script">Fake</a></h2></noscript>';</script>
      <noscript><ul>
        <li><h2><a href="/cover/midnight-city">Cover</a></h2></li>
        <li><H2><A data-href="/outside/ignored" HREF='/m83/midnight-city'>Midnight City</A></H2></li>
        <li><h2><a href="/m83/midnight-city?ref=duplicate">Duplicate</a></h2></li>
        <li><h2><a href="/m83/sets/album">Playlist</a></h2></li>
        <li><h2><a href="https://example.test/unknown/track">External</a></h2></li>
      </ul></noscript>`;
    return new Response(html);
  }
  assert.equal(url.pathname, "/oembed");
  const link = new URL(url.searchParams.get("url"));
  const artist = link.pathname.startsWith("/m83/") ? "M83" : "Cover artist";
  return Response.json({ provider_name:"SoundCloud", title:"Midnight City by " + artist, author_name:artist });
};

(async () => {
  assert.deepEqual(await searchSoundCloud("M83 Midnight City", true), []);
  assert.deepEqual(requests, []);
  const tracks = await searchSoundCloud("M83 Midnight City");
  assert.deepEqual(tracks.map(track => [track.platform, track.artist, track.soundCloudUrl]), [
    ["soundcloud", "M83", "https://soundcloud.com/m83/midnight-city"],
    ["soundcloud", "Cover artist", "https://soundcloud.com/cover/midnight-city"]
  ]);
  assert.deepEqual(requests, ["/search/sounds", "/oembed", "/oembed"]);
  console.log("SoundCloud public title search, exact artist priority, and official-only separation verified.");
})().catch(error => { console.error(error); process.exitCode = 1; });

const run=require(require("path").resolve(process.argv[2],"release-cache.cjs")).processRows;
const data=[{hydratable:"user",data:{id:123,permalink:"Band",username:"Artist"}},{hydratable:"apiClient",data:{id:"12345678"}}];
const page='window.__sc_hydration = '+JSON.stringify(data)+';</script><a href="/band/one"><a href="/band/likes"><a href="/band/sets/other"><a href="/other/two">';
const popular='<a href="https://soundcloud.com/band/two"><a href="/band/one">';
const profile=run(4,{slug:"band",page,popular});
assert.equal(profile.account.user.id,123);
assert.deepEqual(profile.paths,["/band/two","/band/one"]);
assert.equal(run(4,{slug:"other",page,popular}).account,null);
assert.equal(run(4,{slug:"band",page:"window.__sc_hydration=[invalid"}).account,null);
assert.deepEqual(run(5,{known:["a","b","a"],links:["a","c","c"]}),{indices:[2,1],extra:["c"]});
assert.equal(run(6,{path:"/x/y",data:{provider_name:"Other",title:"title"}}),null);
