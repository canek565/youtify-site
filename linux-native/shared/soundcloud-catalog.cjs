"use strict";

function soundCloudUrl(value) {
  if (typeof value !== "string" || value.length > 500) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    if (url.hostname === "on.soundcloud.com" || url.hostname === "snd.sc") {
      return /^\/[A-Za-z0-9]+\/?$/.test(url.pathname) ? url : null;
    }
    if (!["soundcloud.com", "www.soundcloud.com", "m.soundcloud.com"].includes(url.hostname)) return null;
    if (!/^\/[\w-]+\/[\w-]+\/?$/u.test(url.pathname) || /\/(sets|tracks|likes|reposts|followers|following|albums|popular-tracks)\/?$/i.test(url.pathname)) return null;
    url.hostname = "soundcloud.com";
    url.pathname = url.pathname.replace(/\/$/, "");
    url.search = "";
    url.hash = "";
    return url;
  } catch { return null; }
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
  const response = await fetch("https://soundcloud.com/oembed?" + new URLSearchParams({ format:"json", url:url.href }),
    { signal, redirect:"error" });
  if (!response.ok) return [];
  const data = await response.json();
  if (data.provider_name !== "SoundCloud" || typeof data.title !== "string") return [];
  const artist = String(data.author_name || url.pathname.split("/")[1]);
  const by = " by " + artist;
  const title = data.title.endsWith(by) ? data.title.slice(0, -by.length) : data.title;
  return [{
    id:"sc:" + url.pathname, platform:"soundcloud", title, artist,
    externalUrl:url.href, soundCloudUrl:url.href, artwork:artworkUrl(data.thumbnail_url), durationMs:0
  }];
}

async function searchPublicSoundCloud(query) {
  const url = new URL("https://soundcloud.com/search/sounds");
  url.searchParams.set("q", query);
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
  const links = new Set();
  for (const [, section] of page.matchAll(/<noscript\b[^>]*>([\s\S]*?)<\/noscript\s*>/gi)) {
    for (const [, href] of section.matchAll(/<h2\b[^>]*>\s*<a\b[^>]*\bhref=["']([^"'<>]+)["']/gi)) {
      if (!href.startsWith("/")) continue;
      const candidate = soundCloudUrl(url.origin + href);
      if (candidate?.hostname === "soundcloud.com") links.add(candidate.href);
      if (links.size >= 10) break;
    }
    if (links.size >= 10) break;
  }
  const tracks = await Promise.all([...links].map(link => resolveSoundCloudLink(link).catch(() => [])));
  const normalize = value => value.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const expected = normalize(query);
  const relevance = ({ title, artist }) => {
    title = normalize(title);
    artist = normalize(artist);
    if (expected === artist + " " + title || expected === title + " " + artist) return 2;
    return Number(expected === title);
  };
  return tracks.flat().sort((first, second) => relevance(second) - relevance(first));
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
  const params = new URLSearchParams({ q:query.trim(), limit:"20", access:"playable" });
  const response = await fetch("https://api.soundcloud.com/tracks?" + params, {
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
      externalUrl:url.href, soundCloudUrl:url.href, artwork:artworkUrl(track.artwork_url), durationMs:Number(track.duration) || 0
    }];
  });
}

module.exports = { resolveSoundCloudLink, searchSoundCloud };
