"use strict";

const engine = require("./track-engine.cjs");
const encoder = new TextEncoder();
const textDecoder = new TextDecoder();
const operations = { canonical: 0, publicUrl: 1, pageLinks: 2, embedUrl: 3, apiUrl: 4, rank: 5, embedTitle: 6 };

function runSearch(operation, input) {
  if (!engine?.run_soundcloud_search) throw new Error("SoundCloud search engine unavailable");
  const bytes = encoder.encode(input);
  if (!bytes.length) return "";
  const pointer = engine.prepare_soundcloud_input(bytes.length);
  if (!pointer) return "";
  new Uint8Array(engine.memory.buffer, pointer, bytes.length).set(bytes);
  const length = engine.run_soundcloud_search(operations[operation], bytes.length);
  return length ? textDecoder.decode(new Uint8Array(engine.memory.buffer, engine.soundcloud_output(), length)) : "";
}

function soundCloudUrl(value) {
  if (typeof value !== "string") return null;
  const target = runSearch("canonical", value);
  return target ? new URL(target) : null;
}

function artworkUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && /(^|\.)sndcdn\.com$/.test(url.hostname) ? url.href : "";
  } catch { return ""; }
}

async function resolveSoundCloudLink(query) {
  let url = soundCloudUrl(query);
  if (!url) return [];
  const signal = AbortSignal.timeout(4500);
  for (let hop = 0; hop < 3 && url.hostname !== "soundcloud.com"; hop++) {
    const response = await fetch(url, { redirect: "manual", signal });
    await response.body?.cancel();
    const location = response.headers.get("location");
    if (response.status < 300 || response.status >= 400 || !location) return [];
    url = soundCloudUrl(new URL(location, url).href);
    if (!url) return [];
  }
  if (url.hostname !== "soundcloud.com") return [];
  const response = await fetch(runSearch("embedUrl", url.href), { signal, redirect:"error" });
  if (!response.ok) return [];
  const data = await response.json();
  if (data.provider_name !== "SoundCloud" || typeof data.title !== "string") return [];
  const artist = String(data.author_name || url.pathname.split("/")[1]);
  const title = runSearch("embedTitle", data.title.replaceAll("\0", "") + "\0" + artist.replaceAll("\0", ""));
  return [{
    id:"sc:" + url.pathname, platform:"soundcloud", title, artist,
    externalUrl:url.href, soundCloudUrl:url.href, artwork:artworkUrl(data.thumbnail_url), durationMs:0
  }];
}

async function readPublicPage(url) {
  const response = await fetch(url, {
    headers:{ Accept:"text/html" }, signal:AbortSignal.timeout(4000), redirect:"error"
  });
  if (!response.ok || !response.body) throw new Error("SoundCloud public search unavailable");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let page = "", bytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) { page += decoder.decode(); break; }
      bytes += value.byteLength;
      if (bytes > 384 * 1024) break;
      page += decoder.decode(value, { stream:true });
    }
  } finally { await reader.cancel().catch(() => {}); }
  return page;
}

function publicArtistData(page, slug) {
  const data = page.match(/window\.__sc_hydration\s*=\s*(\[[\s\S]*?\])\s*;?\s*<\/script>/i)?.[1];
  if (!data) return null;
  try {
    const rows = JSON.parse(data);
    const user = rows.find(row => row.hydratable === "user")?.data;
    const client = rows.find(row => row.hydratable === "apiClient")?.data?.id;
    if (user?.permalink?.toLowerCase() !== slug || !/^\d+$/.test(String(user.id))) return null;
    return { user, client: typeof client === "string" && /^[a-z0-9_-]{8,100}$/i.test(client) ? client : null };
  } catch { return null; }
}

function artistLinks(page, profile, slug) {
  const links = new Set();
  for (const match of page.matchAll(/\bhref=["']([^"'<>]+)["']/gi)) {
    const href = match[1];
    if (!href.startsWith("/" + slug + "/") && !href.startsWith(profile + "/")) continue;
    const url = soundCloudUrl(new URL(href, profile).href);
    if (!url || url.hostname !== "soundcloud.com") continue;
    const [, account, track, ...rest] = url.pathname.split("/");
    if (account !== slug || !track || rest.length || /^(tracks|sets|albums|likes|reposts|popular-tracks|comments|followers|following|spotlight|stations)$/.test(track)) continue;
    links.add(url.href);
  }
  return links;
}

async function listPublicArtistPages(account, slug) {
  const tracks = [];
  const origin = "https://api-v2.soundcloud.com";
  const route = "/users/" + account.user.id + "/tracks";
  const initial = new URL(route, origin);
  initial.search = new URLSearchParams({ limit: "50", linked_partitioning: "1" });
  const seen = new Set();
  let page = initial;
  while (page && page.origin === origin && page.pathname === route && !page.username && !page.password && seen.size < 240) {
    page.searchParams.set("client_id", account.client);
    if (seen.has(page.href)) break;
    seen.add(page.href);
    try {
      const response = await fetch(page, { redirect: "error", signal: AbortSignal.timeout(5000) });
      if (!response.ok) { await response.body?.cancel(); break; }
      const rows = await response.json();
      if (!Array.isArray(rows.collection)) break;
      for (const track of rows.collection) {
        const url = soundCloudUrl(track.permalink_url);
        if (!url || url.hostname !== "soundcloud.com" || url.pathname.split("/")[1] !== slug ||
            String(track.user?.id) !== String(account.user.id) || typeof track.title !== "string" ||
            track.access === "blocked" || track.policy === "BLOCK") continue;
        tracks.push({
          id: "sc:" + url.pathname, platform: "soundcloud", title: track.title,
          artist: track.user.username || account.user.username || slug,
          externalUrl: url.href, soundCloudUrl: url.href, artwork: artworkUrl(track.artwork_url),
          artistArtwork: artworkUrl(account.user.avatar_url), durationMs: Number(track.duration) || 0,
          plays: Number(track.playback_count) || 0
        });
      }
      page = typeof rows.next_href === "string" ? new URL(rows.next_href, origin) : null;
    } catch { break; }
  }
  return tracks;
}

async function listSoundCloudArtist(slug) {
  if (typeof slug !== "string" || !/^[a-z0-9_-]{1,100}$/i.test(slug)) return [];
  slug = slug.toLowerCase();
  const profile = "https://soundcloud.com/" + slug;
  const [page, popular] = await Promise.all([
    readPublicPage(profile + "/tracks").catch(() => ""),
    readPublicPage(profile + "/popular-tracks").catch(() => "")
  ]);
  const account = publicArtistData(page, slug) || publicArtistData(popular, slug);
  const tracks = account?.client ? await listPublicArtistPages(account, slug) : [];
  const links = new Set([...artistLinks(popular, profile, slug), ...artistLinks(page, profile, slug)]);
  const known = new Map(tracks.map(track => [track.soundCloudUrl, track]));
  for (const link of known.keys()) links.delete(link);
  const extra = (await Promise.all([...links].map(link => resolveSoundCloudLink(link).catch(() => [])))).flat();
  for (const track of extra) {
    known.set(track.soundCloudUrl, { ...track, artistArtwork: artworkUrl(account?.user.avatar_url) });
  }
  return [...known.values()].sort((first, second) => (second.plays || 0) - (first.plays || 0));
}

async function searchPublicSoundCloud(query) {
  const links = runSearch("pageLinks", await readPublicPage(runSearch("publicUrl", query)));
  if (!links) return [];
  const tracks = (await Promise.all(links.split("\n").map(link => resolveSoundCloudLink(link).catch(() => [])))).flat();
  // Convert Unicode to the same folded representation on both platforms before handing it to WASM.
  const normalize = value => value.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const rows = [normalize(query), ...tracks.flatMap(track => [normalize(track.title), normalize(track.artist)])];
  const order = runSearch("rank", rows.join("\0"));
  return order ? order.split(",").map(index => tracks[Number(index)]) : [];
}

async function searchSoundCloud(query, officialOnly = false) {
  if (soundCloudUrl(query)) return resolveSoundCloudLink(query);
  if (typeof query !== "string" || !query.trim() || query.length > 300) return [];
  const token = process.env.YOUTIFY_SOUNDCLOUD_ACCESS_TOKEN;
  if (token) {
    const tracks = await searchSoundCloudApi(query, token).catch(() => null);
    if (tracks) return tracks;
  }
  return officialOnly ? [] : searchPublicSoundCloud(query.trim());
}

async function searchSoundCloudApi(query, token) {
  const response = await fetch(runSearch("apiUrl", query), {
    headers:{ Authorization:"OAuth " + token, Accept:"application/json" },
    redirect:"error", signal:AbortSignal.timeout(4500)
  });
  if (!response.ok) return null;
  const data = await response.json();
  const tracks = Array.isArray(data) ? data : data.collection || [];
  return tracks.flatMap(track => {
    const url = soundCloudUrl(track.permalink_url);
    if (!url || url.hostname !== "soundcloud.com" || !track.title || !track.user?.username || track.access === "blocked") return [];
    return [{
      id:"sc:" + url.pathname, platform:"soundcloud", title:track.title, artist:track.user.username,
      externalUrl:url.href, soundCloudUrl:url.href, artwork:artworkUrl(track.artwork_url),
      artistArtwork:artworkUrl(track.user.avatar_url), durationMs:Number(track.duration) || 0
    }];
  });
}

module.exports = { resolveSoundCloudLink, searchSoundCloud, listSoundCloudArtist };
