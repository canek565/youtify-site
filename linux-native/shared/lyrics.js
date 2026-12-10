import { timedLineIndex, rankLyricsMatches, parseLrcRows } from "./track-ranker.js";

const cache = new Map();
let retryAfter = 0;

export function parseSyncedLyrics(lrc) {
  if (typeof lrc !== "string") return [];
  const offset = Number(lrc.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1] ?? 0) / 1000;
  const parsed = parseLrcRows(lrc, offset);
  if (parsed) return parsed.some(line => line.text) ? parsed : [];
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
  return timedLineIndex(lines, progress);
}

function normal(value) {
  return String(value ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "");
}

function mainArtist(value) {
  return String(value ?? "").split(/\s+(?:feat\.?|ft\.?|featuring|with)\s+|\s*[;,]\s*|\s+(?:&|×|x)\s+/iu)[0].trim();
}

function cleanTitle(value, artist) {
  const words = String(value ?? "").trim().split(/\s+[-–—]\s+/);
  if (words.length > 1 && normal(words[0]) === normal(artist)) words.shift();
  const label = /^(?:official(?:\s+(?:music|hd|4k|uhd|1080p))*\s+(?:audio|video|visualizer)(?:\s+(?:hd|4k|uhd|1080p))?|lyrics?|lyric video|visualizer|audio|music video|remaster(?:ed)?(?:\s+\d{4})?|\d{4}\s+remaster(?:ed)?|(?:album|single|radio)\s+(?:edit|version|mix)|feat\.?\s+.+|ft\.?\s+.+|featuring\s+.+)$/iu;
  let title = words.join(" - ");
  let previous;
  do {
    previous = title;
    title = title.replace(/\s*(?:\(([^()]*)\)|\[([^\[\]]*)\]|\s[-–—|]\s([^|]+))\s*$/u,
      (whole, round, square, suffix) => label.test((round ?? square ?? suffix).trim()) ? "" : whole).trim();
  } while (title !== previous);
  return title.replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.+$/iu, "").trim();
}

function equivalent(left, right) {
  const key = normal(left);
  if (!key) return false;
  const other = normal(right);
  if (key === other) return true;
  if (!/\p{Script=Latin}/u.test(key + other)) return false;
  const fold = value => value.normalize("NFD").replace(/(\p{Script=Latin})\p{M}+/gu, "$1");
  return fold(key) === fold(other);
}

export function selectLyrics(records, title, artist, album, duration, credits = []) {
  if (!Array.isArray(records) || !normal(title) || !normal(artist)) return { status: "missing" };
  const primary = credits[0] || mainArtist(artist);
  const clean = cleanTitle(title, primary);
  const albumKey = normal(album);
  const matches = [];
  for (const record of records) {
    if (!record) continue;
    const name = record.trackName ?? record.name;
    const exactTitle = equivalent(name, title);
    const exactArtist = equivalent(record.artistName, artist);
    if (!exactTitle && !equivalent(cleanTitle(name, primary), clean)) continue;
    if (!exactArtist && !equivalent(mainArtist(record.artistName), primary)) continue;
    const flags = Number(Boolean(record.syncedLyrics?.trim?.())) |
      (Number(Boolean(record.plainLyrics?.trim?.())) << 1) | (Number(record.instrumental === true) << 2);
    if (!flags) continue;
    const length = Number(record.duration);
    matches.push({ record, flags, identity: exactTitle && exactArtist ? 3 : exactArtist ? 2 : 1,
      album: Boolean(albumKey && normal(record.albumName) === albumKey),
      distance: duration > 0 && length > 0 ? Math.abs(duration - length) : -1 });
  }
  const ranked = rankLyricsMatches(matches).filter(item => item.mode).sort((a, b) => b.score - a.score);
  let plain;
  let instrumental = false;
  for (const { record, mode } of ranked) {
    if (mode === 1) { instrumental = true; continue; }
    const lines = parseSyncedLyrics(record.syncedLyrics);
    if (mode === 3 && lines.length) return { status: "synced", lines };
    const text = record.plainLyrics?.trim?.() || lines.map(line => line.text).filter(Boolean).join("\n");
    if (text && !plain) plain = { status: "plain", text };
  }
  return plain || { status: instrumental ? "instrumental" : "missing" };
}

export async function fetchLyrics(title, artist, album, duration, signal, credits = []) {
  const key = JSON.stringify([title, artist, album, duration, credits]);
  if (cache.has(key)) return cache.get(key);
  if (Date.now() < retryAfter) throw new Error("Lyrics rate limited");
  const primary = credits[0] || mainArtist(artist);
  const clean = cleanTitle(title, primary);
  const records = [];
  const searches = [{ track_name: title, artist_name: artist }];
  if (clean !== title || primary !== artist) searches.push({ track_name: clean, artist_name: primary });
  searches.push({ q: clean + " " + primary });
  let result = { status: "missing" };
  let failed = false;
  for (const parameters of searches) {
    try {
      signal.throwIfAborted();
      if (Date.now() < retryAfter) { failed = true; break; }
      const url = new URL("https://lrclib.net/api/search");
      url.search = new URLSearchParams(parameters);
      const response = await fetch(url, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(2800)]),
        credentials: "omit", headers: { "Lrclib-Client": "Youtify/0.8.0 (https://youtify-site.vercel.app/)" }
      });
      if (response.status === 429) {
        retryAfter = Date.now() + (Number(response.headers.get("Retry-After")) || 60) * 1000;
        failed = true;
        break;
      }
      if (response.status === 404) continue;
      if (!response.ok) { failed = true; continue; }
      const data = await response.json();
      if (Array.isArray(data)) records.push(...data);
      result = selectLyrics(records, title, artist, album, duration, credits);
      if (result.status === "synced") break;
    } catch (error) {
      if (signal.aborted) throw error;
      failed = true;
    }
  }
  if (result.status === "missing" && failed) throw new Error("Lyrics service unavailable");
  if (result.status !== "missing") {
    if (cache.size >= 40) cache.delete(cache.keys().next().value);
    cache.set(key, result);
  }
  return result;
}

const messages = {
  loading: "Загружаем текст…",
  missing: "Текст для этой записи не найден",
  instrumental: "Инструментальный трек",
  error: "Не удалось загрузить текст"
};

export function useLyricsDisplay(React) {
  const { useCallback, useEffect, useRef, useState } = React;
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const fullscreenShell = useRef(null);
  const collapse = useCallback(() => {
    const shell = fullscreenShell.current;
    fullscreenShell.current = null;
    setExpanded(false);
    if (shell && document.fullscreenElement === shell) void document.exitFullscreen().catch(() => {});
  }, []);
  const close = useCallback(() => { collapse(); setOpen(false); }, [collapse]);
  useEffect(() => {
    const changed = () => {
      if (fullscreenShell.current && document.fullscreenElement !== fullscreenShell.current) collapse();
    };
    document.addEventListener("fullscreenchange", changed);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      const shell = fullscreenShell.current;
      fullscreenShell.current = null;
      if (shell && document.fullscreenElement === shell) void document.exitFullscreen().catch(() => {});
    };
  }, [collapse]);
  const toggleExpanded = event => {
    if (expanded) { collapse(); return; }
    setExpanded(true);
    const shell = event.currentTarget.closest(".app-shell");
    if (!document.fullscreenElement && shell?.requestFullscreen) {
      fullscreenShell.current = shell;
      void shell.requestFullscreen().then(() => {
        if (fullscreenShell.current !== shell && document.fullscreenElement === shell) {
          void document.exitFullscreen().catch(() => {});
        }
      }).catch(() => {
        if (fullscreenShell.current === shell) fullscreenShell.current = null;
      });
    }
  };
  return { open, expanded, show: () => setOpen(true), close, collapse, toggleExpanded };
}

export function LyricsPanel({ React, JSX, track, progress, seek, display, tr }) {
  const { useEffect, useRef, useState } = React;
  const [result, setResult] = useState({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const viewport = useRef(null);
  const { expanded, close, collapse, toggleExpanded } = display;
  const expandLabel = tr(expanded ? "Свернуть текст" : "Текст на весь экран");
  const active = result.status === "synced" ? activeLyricLine(result.lines, progress) : -1;
  const { title, artist, album, durationMs } = track;
  const credits = track.artistNames;
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
      setResult({ status: "error" });
    }, 10_000);
    setResult({ status: "loading" });
    fetchLyrics(title, artist, album, Math.round(durationMs / 1000) || 0, controller.signal, credits)
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(() => { if (!controller.signal.aborted) setResult({ status: "error" }); })
      .finally(() => clearTimeout(timeout));
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [title, artist, album, durationMs, credits, attempt]);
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
  }, [active, result, expanded]);
  useEffect(() => {
    const keyboard = event => {
      if (event.key === "Escape" && !event.defaultPrevented && !document.fullscreenElement) {
        if (expanded) collapse();
        else close();
      }
    };
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, [expanded, collapse, close]);
  return JSX.jsxs("section", { className: expanded ? "lyrics-panel lyrics-expanded" : "lyrics-panel", "aria-label": tr("Текст песни"), children: [
    JSX.jsxs("header", { className: "lyrics-header", children: [
      JSX.jsxs("div", { children: [JSX.jsx("strong", { children: title }), JSX.jsx("small", { children: artist })] }),
      JSX.jsxs("div", { className: "lyrics-actions", children: [
        JSX.jsx("button", { type: "button", className: "icon-button lyrics-expand", title: expandLabel,
          "aria-label": expandLabel, "aria-pressed": expanded, onClick: toggleExpanded, children:
          JSX.jsx("svg", { viewBox: "0 0 24 24", width: 16, height: 16, fill: "none", stroke: "currentColor", strokeWidth: 1.8,
            strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children:
            JSX.jsx("path", { d: expanded
              ? "M8 3v5H3m13-5v5h5M3 16h5v5m13-5h-5v5"
              : "M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" }) })
        }),
        JSX.jsx("button", { type: "button", className: "icon-button", "aria-label": tr("Закрыть"), onClick: close, children: "×" })
      ] })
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
