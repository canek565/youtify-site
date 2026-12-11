"use strict";

const fs = require("node:fs");
const [backend, renderer] = process.argv.slice(2);
function update(file, transform) {
  const source = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
  fs.writeFileSync(file, transform(source, (code, before, after) => {
    if (!code.includes(before)) throw new Error("Missing discovery anchor: " + before);
    return code.replace(before, () => after);
  }));
}

update(backend, (code, replace) => {
  code = replace(code, 'async function getRecommendations(names) {', `const discoveryGenres = new Map([
  ["rock", { id: 152, seeds: ["Foo Fighters", "AC/DC", "Nirvana"] }],
  ["electronic", { id: 106, seeds: ["The Prodigy", "Justice", "Daft Punk"] }],
  ["hiphop", { id: 116, seeds: ["Nas", "Kendrick Lamar", "A Tribe Called Quest"] }],
  ["lofi", { seeds: ["Jinsang", "idealism", "Nujabes", "Kupla", "eevee", "SwuM"] }],
  ["pop", { id: 132, seeds: ["Dua Lipa", "Rihanna", "The Weeknd"] }],
  ["jazz", { id: 129, seeds: ["Miles Davis", "John Coltrane", "Bill Evans"] }],
  ["trap", { seeds: ["Future", "Young Thug", "Gucci Mane", "21 Savage", "Metro Boomin", "Migos"] }],
  ["indie", { seeds: ["Alvvays", "Big Thief", "Japanese Breakfast", "The Strokes", "Beach House", "Soccer Mommy"] }]
]);
async function getGenreDiscovery(key) {
  const genre = discoveryGenres.get(key);
  if (!genre) return { artists: [], tracks: [] };
  let names = genre.seeds;
  if (genre.id) {
    const listing = await fetchDeezer("genre/" + genre.id + "/artists?limit=20").catch(() => null);
    const catalog = (listing?.data || []).map(artist => artist.name).filter(Boolean);
    if (catalog.length) names = catalog.slice(0, 6).concat(names.slice(0, 2));
  }
  return getRecommendations(names);
}
async function getRecommendations(names) {
  if (typeof names === "string") return getGenreDiscovery(names);
  if (!Array.isArray(names)) return { artists: [], tracks: [] };`);
  code = replace(code, 'tracks: selectCatalogRecommendations(sources.flatMap(bundle => bundle.tracks),',
    'groups: sources,\n    tracks: selectCatalogRecommendations(sources.flatMap(bundle => bundle.tracks),');
  return replace(code, 'return { tracks, artists };\n    })',
    'return { name, tracks, artists };\n    })');
});

update(renderer, (code, replace) => {
  code = code.replaceAll('homeMix: [],', 'homeMix: [], discoveryMixes: [],');
  code = replace(code, '      set({ homeMix });', `      const seen = new Set(recent.map(keyOf));
      const archive = pickRecommendationItems(state.liked.filter(track => !seen.has(keyOf(track))),
        keyOf, 18, { allowed: track => (get().config.allowLiveVersions || !isLiveTrack(track)) && !isRemixOrCover(track), shuffle: "after" });
      const usedSeeds = new Set();
      const themed = [];
      for (const group of first.groups || []) {
        const seed = artistOf({ artist: group.name });
        if (!seed || usedSeeds.has(seed)) continue;
        const neighbors = new Set(group.artists.map(artist => artistOf({ artist: artist.name })));
        const tracks = rankPersonalMix(candidates.filter(track => {
          const artist = artistOf(track);
          return artist === seed || neighbors.has(artist);
        }), artistOf, track => artistOf(track) === seed ? 25 : 10, 18);
        if (tracks.length < 3) continue;
        usedSeeds.add(seed);
        for (const artist of neighbors) usedSeeds.add(artist);
        themed.push({ id: "taste-" + seed, name: group.name, tracks });
        if (themed.length >= 4) break;
      }
      const discoveryMixes = [
        { id: "supermix", name: tr("Мой супермикс"), tracks: homeMix },
        ...themed,
        { id: "archive", name: tr("Архивный микс"), tracks: archive }
      ].filter(mix => mix.tracks.length);
      set({ homeMix, discoveryMixes });`);
  code = replace(code, 'if (recent.length + state.liked.length < 5 && artistSubscriptions(state).length === 0) { set({ homeMix: [] }); return; }',
    'if (recent.length + state.liked.length === 0 && artistSubscriptions(state).length === 0) { set({ homeMix: [], discoveryMixes: [] }); return; }');
  const start = code.indexOf('  const playedCount = ', code.indexOf('function Home('));
  const end = code.indexOf('  return /*', start);
  if (start < 0 || end < 0) throw new Error("Missing Home controls");
  code = code.slice(0, start) + `  const mixes = useStore(state => state.discoveryMixes);
  const profileId = useStore(state => state.activeProfileId);
  const playPlaylist = useStore(state => state.playPlaylist);
  const [genreResult, setGenreResult] = reactExports.useState(null);
  const genreRequest = reactExports.useRef(0);
  reactExports.useEffect(() => {
    setGenreResult(null);
    return () => { genreRequest.current += 1; };
  }, [profileId]);
  const genreKeys = ["rock", "electronic", "hiphop", "lofi", "pop", "jazz", "trap", "indie"];
  const openGenre = async (genre, index) => {
    const request = ++genreRequest.current;
    const id = "genre-" + genreKeys[index];
    setGenreResult({ id, name: tr(genre), tracks: [], loading: true });
    try {
      const result = await api.getRecommendations(genreKeys[index]);
      const tracks = pickRecommendationItems(filterLive(result.tracks, allowLive),
        track => normalize(canonicalTitle(track.title)) + "|" + artistProfileKey(track.artist), 30);
      if (request === genreRequest.current) setGenreResult({ id, name: tr(genre), tracks });
    } catch {
      if (request === genreRequest.current) setGenreResult({ id, name: tr(genre), tracks: [] });
    }
  };
  const playMix = mix => playPlaylist({ id: "artist-queue:discovery-" + mix.id, tracks: mix.tracks });
` + code.slice(end);
  code = replace(code, '    playedCount >= 5 &&', `    mixes.length > 0 && jsxRuntimeExports.jsxs("section", { className: "home-section", children: [
      jsxRuntimeExports.jsx("h2", { children: tr("Миксы для вас") }),
      jsxRuntimeExports.jsx("div", { className: "track-grid compact-grid", children: mixes.map(mix =>
        jsxRuntimeExports.jsxs("button", {
          type: "button",
          className: "artist-card",
          onClick: () => playMix(mix),
          children: [
            jsxRuntimeExports.jsx("div", { className: "artist-card-art", children: mix.tracks.find(track => track.artwork)?.artwork ?
              jsxRuntimeExports.jsx("img", { src: mix.tracks.find(track => track.artwork).artwork, alt: "", loading: "lazy" }) :
              jsxRuntimeExports.jsx(Radio, { size: 24 }) }),
            jsxRuntimeExports.jsx("span", { className: "artist-card-name", children: mix.name }),
            jsxRuntimeExports.jsx("span", { className: "section-hint", children: [...new Set(mix.tracks.map(track => track.artist))].slice(0, 3).join(" · ") })
          ]
        }, mix.id)
      ) })
    ] }),
    (homeMix.length > 0 || loadingHomeMix) &&`);
  code = replace(code, 'onClick: () => runSearch(tr(genre)),', 'onClick: () => void openGenre(genre, index),');
  return replace(code, '        genre\n      )) })', `        genre
      )) }),
      genreResult && jsxRuntimeExports.jsxs("div", { className: "home-section", children: [
        jsxRuntimeExports.jsxs("div", { className: "section-title-row", children: [
          jsxRuntimeExports.jsx("h2", { children: genreResult.name }),
          genreResult.tracks.length > 0 && jsxRuntimeExports.jsx("button", { type: "button", className: "secondary-button",
            onClick: () => playMix(genreResult), children: tr("Слушать") })
        ] }),
        genreResult.loading ? jsxRuntimeExports.jsx("div", { className: "artist-empty", children: tr("Загрузка…"), role: "status" }) :
          genreResult.tracks.length ? jsxRuntimeExports.jsx("div", { className: "track-grid compact-grid", children:
            genreResult.tracks.map(track => jsxRuntimeExports.jsx(TrackCard, { track, onOpenTrackArtist }, track.id)) }) :
          jsxRuntimeExports.jsx("div", { className: "artist-empty", children: tr("Ничего не найдено") })
      ] })`);
});
