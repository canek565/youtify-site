(async () => {
  if (window.__youtifySmokeStarted) return;
  window.__youtifySmokeStarted = true;
  try {
    const version = await window.api.appVersion();
    if (version !== window.__youtifyTestVersion) throw new Error("Wrong version: " + version);
    const { loadTrackRanker, sortTracksByPopularity, restoreCollectionOrder, collectionDuration, buildPlaybackQueue,
      sortByNumericRank, pickShuffledQueueTrack, queueRemovalCursor, previousTrackIndex,
      removeLibraryTrack, updatePlayHistory, toggleLibraryFavorite, appendLibraryPage,
      selectDistinctLibraryItems, matchesLibraryPhrase } =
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
    if (pickShuffledQueueTrack(tracks, "one", new Set(["two"]), null, () => 0)?.id !== "three" ||
        queueRemovalCursor(2, false, 4) !== 3 || queueRemovalCursor(2, true, -1) !== 2 ||
        previousTrackIndex(3, -1, 2, false) !== 1 || previousTrackIndex(3, 0, -1, true) !== 2) {
      throw new Error("Unexpected shuffle or removal cursor");
    }
    const ids = items => items.map(track => track.id).join();
    const [one, two, three] = tracks;
    if (ids(removeLibraryTrack(tracks, "two")) !== "one,three" ||
        ids(updatePlayHistory([one, two, one, three], one, 2)) !== "one,two" ||
        ids(toggleLibraryFavorite(tracks, two, (left, right) => left.id === right.id)) !== "one,three" ||
        ids(appendLibraryPage([one, two], [two, three])) !== "one,two,three") {
      throw new Error("Unexpected library or search paging order");
    }
    if (!matchesLibraryPhrase("киноспокойнаяночь", "спокойнаяночь", "кино", "группакрови") ||
        matchesLibraryPhrase("другаяночь", "спокойнаяночь", "кино", "группакрови") ||
        ids(selectDistinctLibraryItems([one], [one, two, two, three], track => track.id, 1)) !== "two") {
      throw new Error("Unexpected library phrase matching or radio track selection");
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
    if (window.__youtifyTestWidget) {
      const frame = document.createElement("iframe");
      const origin = "https://w.soundcloud.com";
      frame.className = "soundcloud-recording";
      frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
      frame.setAttribute("allow", "autoplay");
      frame.src = origin + "/player/?" + new URLSearchParams({ url: window.__youtifyTestWidget });
      await new Promise((resolve, reject) => {
        let matched = false;
        const send = (method, value) => frame.contentWindow?.postMessage(JSON.stringify({ method, value }), origin);
        const finish = error => {
          clearTimeout(timeout);
          clearInterval(probe);
          window.removeEventListener("message", message);
          frame.remove();
          if (error) reject(error);
          else resolve();
        };
        const message = event => {
          if (event.origin !== origin || event.source !== frame.contentWindow) return;
          let data;
          try { data = JSON.parse(event.data); } catch { return; }
          if (!matched && data.method === "getDuration" && Number(data.value) > 150000 && Number(data.value) < 158000) {
            matched = true;
            send("addEventListener", "playProgress");
            send("setVolume", 0);
            send("play");
          }
          if (matched && data.method === "playProgress" && Number(data.value?.currentPosition) > 0) {
            finish();
          }
        };
        const timeout = setTimeout(() => finish(new Error("SoundCloud widget did not play the verified recording")), 13_000);
        const probe = setInterval(() => send("getDuration"), 350);
        window.addEventListener("message", message);
        document.body.append(frame);
      });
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
