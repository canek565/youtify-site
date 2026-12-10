(async () => {
  if (window.__youtifySmokeStarted) return;
  window.__youtifySmokeStarted = true;
  try {
    const version = await window.api.appVersion();
    if (version !== window.__youtifyTestVersion) throw new Error("Wrong version: " + version);
    const { loadTrackRanker, sortTracksByPopularity, restoreCollectionOrder, collectionDuration, buildPlaybackQueue, sortByNumericRank } =
      await import("./assets/track-ranker.js");
    await loadTrackRanker();
    const tracks = [{ id: "one", plays: 1 }, { id: "two", plays: 2 }, { id: "three", plays: 1 }];
    if (sortTracksByPopularity(tracks, "plays").map(track => track.id).join() !== "two,one,three") {
      throw new Error("Unexpected popularity order");
    }
    const rankByMatch = track => track.id === "three" ? 2 : 1;
    if (sortByNumericRank(tracks, rankByMatch, track => track.plays).map(track => track.id).join() !== "three,two,one") {
      throw new Error("Unexpected catalog relevance order");
    }
    const queue = [{ id: "three" }, { id: "deleted" }, { id: "three" }];
    if (restoreCollectionOrder(tracks, queue).map(track => track.id).join() !== "three,one,two" ||
        collectionDuration([{ durationMs: 40_000 }, { durationMs: 35_000 }, { durationMs: "20" }]) !== 75_000) {
      throw new Error("Unexpected playlist order or duration");
    }
    const merged = buildPlaybackQueue([...tracks, { id: "spotify", platform: "spotify" }], 1, [{ id: "radio" }], false);
    if (merged.map(track => track.id).join() !== "two,three,spotify,one,radio") {
      throw new Error("Unexpected playback queue");
    }
    const { parseSyncedLyrics, activeLyricLine, selectLyrics, useLyricsDisplay } = await import("./assets/lyrics.js");
    const lyricsStyles = document.querySelector('link[href$="/lyrics.css"]')?.sheet;
    if (typeof useLyricsDisplay !== "function" || !lyricsStyles?.cssRules.length) {
      throw new Error("Lyrics display controls or stylesheet missing");
    }
    if (!document.querySelector('link[href$="/motion.css"]')?.sheet?.cssRules.length) {
      throw new Error("Interface animation stylesheet missing");
    }
    const lyrics = parseSyncedLyrics("[00:02.00]First line\n[00:04.50]Second line");
    if (activeLyricLine(lyrics, 1) !== -1 || lyrics[activeLyricLine(lyrics, 5)]?.text !== "Second line") {
      throw new Error("Unexpected lyrics timing");
    }
    const record = { trackName: "Fixture", artistName: "Artist", duration: 100 };
    const chosen = selectLyrics([{ ...record, plainLyrics: "Plain" },
      { ...record, syncedLyrics: "[00:01.00]Timed" }], "Fixture", "Artist", "", 100);
    if (chosen.status !== "synced" || activeLyricLine(chosen.lines, 2) !== 0 || activeLyricLine(lyrics, 5) !== 1) {
      throw new Error("Unexpected lyrics record or stale timing table");
    }
    const audio = new Audio(window.__youtifyTestAudio);
    window.__youtifySmokePlayer = audio;
    const started = performance.now();
    await audio.play();
    await new Promise((resolve, reject) => {
      audio.addEventListener("timeupdate", () => { if (audio.currentTime > 0) resolve(); });
      audio.addEventListener("error", () => reject(audio.error), { once: true });
    });
    await window.api.audioTiming("playing", performance.now() - started);
  } catch (error) {
    console.error("Linux audio smoke test:", error);
    await window.api?.audioTiming("unavailable", 0);
  }
})();
