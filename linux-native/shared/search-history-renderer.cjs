const fs = require("node:fs");
const path = require("node:path");
const [bundle, recordings] = process.argv.slice(2);

function replace(source, before, after) {
  if (!source.includes(before)) throw new Error("Missing patch anchor " + before);
  return source.replace(before, after);
}

const videoLabel = String.raw`official\s+(?:(?:music|hd|4k|1080p|720p|uhd|remastered)\s+)*video(?:\s+(?:hd|4k|1080p|720p|uhd|remastered))?`;
let backend = fs.readFileSync(recordings, "utf8").replaceAll("\r\n", "\n");
backend = replace(backend, 'lyrics?|lyric video|audio|music video', videoLabel + '|lyrics?|lyric video|audio|music video');
backend = replace(backend, '  if (!isLiveTrack(track)) return title;\n', '');
backend = replace(backend, '  const stripLiveBracket =', '  if (!isLiveTrack(track)) return title;\n  const stripLiveBracket =');

let source = fs.readFileSync(bundle, "utf8").replaceAll("\r\n", "\n");
source = replace(source, 'import { loadTrackRanker,', 'import { updateSearchHistory, compatibleVideoDuration, loadTrackRanker,');
source = replace(source, '/\\bofficial (?:music )?video\\b/i.test(track.originalTitle || "")',
  '/\\b' + videoLabel + '\\b/i.test(track.originalTitle || track.title || "")');
source = replace(source, 'length > 0 && candidate.durationMs >= length * 0.65 &&\n    candidate.durationMs <= length * 1.6',
  'compatibleVideoDuration(length, candidate.durationMs)');
source = source.replaceAll('api.playbackTitle(isLiveTrack(track) ? track : { ...track, originalTitle: null })',
  'api.playbackTitle(isLiveTrack(track) || usesVideoCut(track) ? track : { ...track, originalTitle: null })');
source = replace(source, 'function App() {', [
  'function searchHistoryKey(profile) { return "youtify-search-history:" + profile; }',
  'function readSearchHistory(profile) {',
  '  try {',
  '    const rows = JSON.parse(localStorage.getItem(searchHistoryKey(profile)));',
  '    return Array.isArray(rows) ? rows.filter(row => typeof row === "string" && row.trim()).slice(0, 5) : [];',
  '  } catch { return []; }',
  '}',
  'function App() {',
  '  const [showSearchHistory, setShowSearchHistory] = reactExports.useState(false);'
].join('\n'));
source = replace(source, '  const submitSearch = (event) => {\n    event.preventDefault();\n    navigate("search");\n    void search();\n  };', [
  '  const runSearch = (value) => {',
  '    const term = value.trim();',
  '    if (!term) return;',
  '    const history = updateSearchHistory(readSearchHistory(activeProfileId), term);',
  '    try { localStorage.setItem(searchHistoryKey(activeProfileId), JSON.stringify(history)); } catch {}',
  '    setShowSearchHistory(false);',
  '    setQuery(term);',
  '    navigate("search");',
  '    void search(term);',
  '  };',
  '  const submitSearch = (event) => { event.preventDefault(); runSearch(query); };',
  '  const searchHistory = showSearchHistory && !query.trim() ? readSearchHistory(activeProfileId) : [];'
].join('\n'));
source = replace(source, 'className: "search-bar", onSubmit: submitSearch, children:', [
  'className: "search-bar", onSubmit: submitSearch,',
  '          onFocus: () => setShowSearchHistory(true),',
  '          onBlur: (event) => { if (!event.currentTarget.contains(event.relatedTarget)) setShowSearchHistory(false); },',
  '          onKeyDown: (event) => { if (event.key === "Escape") setShowSearchHistory(false); },',
  '          children:'
].join('\n'));
source = replace(source, 'className: "clear-search", onClick: () => setQuery("")',
  'className: "clear-search", onClick: () => { setQuery(""); setShowSearchHistory(true); }');
source = replace(source, 'className: "search-submit", children: t2("find") })',
  'className: "search-submit", children: t2("find") }),\n' +
  '          searchHistory.length > 0 && jsxRuntimeExports.jsx("div", { className: "search-history", children: searchHistory.map(term =>\n' +
  '            jsxRuntimeExports.jsx("button", { type: "button", onClick: () => runSearch(term), children: term }, term)) })');

fs.writeFileSync(recordings, backend);
fs.writeFileSync(bundle, source);
const styles = path.join(path.dirname(bundle), "index-BNFnkNWZ.css");
fs.appendFileSync(styles, '\n.search-bar { position: relative; overflow: visible; }\n' +
  '.search-history { position: absolute; z-index: 20; top: calc(100% + 6px); inset-inline: 0; padding: 5px; border: 1px solid var(--border, #303037); border-radius: 12px; background: var(--surface, #1a1a20); box-shadow: 0 7px 24px #0006; }\n' +
  '.search-history button { display: block; width: 100%; padding: 8px 12px; border: 0; border-radius: 7px; background: transparent; color: inherit; text-align: start; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n' +
  '.search-history button:hover, .search-history button:focus-visible { background: #ffffff15; }\n');
