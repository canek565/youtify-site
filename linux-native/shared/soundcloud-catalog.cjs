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

async function searchSoundCloud(query) {
  if (soundCloudUrl(query)) return resolveSoundCloudLink(query);
  const token = process.env.YOUTIFY_SOUNDCLOUD_ACCESS_TOKEN;
  if (!token || typeof query !== "string" || !query.trim() || query.length > 300) return [];
  const params = new URLSearchParams({ q:query.trim(), limit:"20", access:"playable" });
  const response = await fetch("https://api.soundcloud.com/tracks?" + params, {
    headers:{ Authorization:"OAuth " + token, Accept:"application/json" },
    redirect:"error", signal:AbortSignal.timeout(4500)
  });
  if (!response.ok) return [];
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
