const cache = new Map();
let retryAfter = 0;

export function parseSyncedLyrics(lrc) {
  if (typeof lrc !== "string") return [];
  const offset = Number(lrc.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1] ?? 0) / 1000;
  const lines = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const stamps = raw.match(/^(?:\[\d+:[0-5]\d(?:\.\d+)?\])+/)?.[0];
    if (!stamps) continue;
    const text = raw.slice(stamps.length).trim();
    for (const match of stamps.matchAll(/\[(\d+):([0-5]\d(?:\.\d+)?)\]/g)) {
      const time = Math.max(0, Number(match[1]) * 60 + Number(match[2]) + offset);
      if (Number.isFinite(time)) lines.push({ time, text });
    }
  }
  return lines.some(line => line.text) ? lines.sort((a, b) => a.time - b.time) : [];
}

export function activeLyricLine(lines, progress) {
  let left = 0;
  let right = lines.length;
  while (left < right) {
    const middle = Math.floor((left + right) / 2);
    if (lines[middle].time <= progress) left = middle + 1;
    else right = middle;
  }
  return left - 1;
}

function normal(value) {
  return String(value ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

export function selectLyrics(records, title, artist, album, duration) {
  const titleKey = normal(title);
  const artistKey = normal(artist);
  const albumKey = normal(album);
  const matches = Array.isArray(records) ? records.filter(record => record &&
    normal(record.trackName ?? record.name) === titleKey && normal(record.artistName) === artistKey &&
    (!duration || !record.duration || Math.abs(duration - record.duration) <= 7)) : [];
  const albumMatch = record => Boolean(albumKey && normal(record.albumName) === albumKey);
  const distance = record => duration ? Math.abs(duration - (record.duration || 0)) : 0;
  matches.sort((left, right) => Number(albumMatch(right)) - Number(albumMatch(left)) ||
    distance(left) - distance(right) || Number(Boolean(right.syncedLyrics)) - Number(Boolean(left.syncedLyrics)));
  const match = matches.find(record => record.instrumental || record.syncedLyrics || record.plainLyrics);
  if (match?.instrumental) return { status: "instrumental" };
  const lines = parseSyncedLyrics(match?.syncedLyrics);
  if (lines.length) return { status: "synced", lines };
  const text = typeof match?.plainLyrics === "string" && match.plainLyrics.trim();
  return text ? { status: "plain", text } : { status: "missing" };
}

async function fetchLyrics(title, artist, album, duration, signal) {
  const key = JSON.stringify([title, artist, album, duration]);
  if (cache.has(key)) return cache.get(key);
  if (Date.now() < retryAfter) throw new Error("Lyrics rate limited");
  const url = new URL("https://lrclib.net/api/search");
  url.search = new URLSearchParams({ track_name: title, artist_name: artist });
  const response = await fetch(url, {
    signal, credentials: "omit", headers: { "Lrclib-Client": "Youtify/0.6.9 (https://youtify-site.vercel.app/)" }
  });
  if (response.status === 429) {
    retryAfter = Date.now() + (Number(response.headers.get("Retry-After")) || 60) * 1000;
  }
  if (!response.ok && response.status !== 404) throw new Error("Lyrics service unavailable");
  const result = selectLyrics(response.ok ? await response.json() : [], title, artist, album, duration);
  if (cache.size >= 40) cache.delete(cache.keys().next().value);
  cache.set(key, result);
  return result;
}

const messages = {
  loading: "Загружаем текст…",
  missing: "Текст для этой записи не найден",
  instrumental: "Инструментальный трек",
  error: "Не удалось загрузить текст"
};

export function LyricsPanel({ React, JSX, track, progress, seek, onClose, tr }) {
  const { useEffect, useRef, useState } = React;
  const [result, setResult] = useState({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const viewport = useRef(null);
  const active = result.status === "synced" ? activeLyricLine(result.lines, progress) : -1;
  const { title, artist, album, durationMs } = track;
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
      setResult({ status: "error" });
    }, 10_000);
    setResult({ status: "loading" });
    fetchLyrics(title, artist, album, Math.round(durationMs / 1000) || 0, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(() => { if (!controller.signal.aborted) setResult({ status: "error" }); })
      .finally(() => clearTimeout(timeout));
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [title, artist, album, durationMs, attempt]);
  useEffect(() => {
    const container = viewport.current;
    if (!container) return;
    const row = container.querySelector('[aria-current="true"]');
    if (!row) {
      if (active === -1) container.scrollTop = 0;
      return;
    }
    const top = row.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop;
    container.scrollTo({ top: top - (container.clientHeight - row.offsetHeight) * 0.35,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [active, result]);
  useEffect(() => {
    const keyboard = event => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, [onClose]);
  return JSX.jsxs("section", { className: "lyrics-panel", "aria-label": tr("Текст песни"), children: [
    JSX.jsxs("header", { className: "lyrics-header", children: [
      JSX.jsxs("div", { children: [JSX.jsx("strong", { children: title }), JSX.jsx("small", { children: artist })] }),
      JSX.jsx("button", { type: "button", className: "icon-button", "aria-label": tr("Закрыть"), onClick: onClose, children: "×" })
    ] }),
    JSX.jsx("div", { className: "lyrics-scroll", ref: viewport, children:
      result.status === "synced" ? result.lines.map((line, index) => line.text
        ? JSX.jsx("button", { type: "button", className: "lyrics-line", "aria-current": index === active ? "true" : undefined,
          onClick: () => seek(line.time), children: line.text }, index)
        : JSX.jsx("div", { className: "lyrics-gap", "aria-current": index === active ? "true" : undefined }, index))
        : result.status === "plain" ? JSX.jsx("div", { className: "lyrics-plain", children: result.text })
        : JSX.jsxs("div", { className: "lyrics-status", role: "status", children: [
          tr(messages[result.status]), result.status === "error" && JSX.jsx("button", { type: "button", className: "secondary-button",
            onClick: () => setAttempt(value => value + 1), children: tr("Повторить загрузку") })
        ] })
    })
  ] });
}
