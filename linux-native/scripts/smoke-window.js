(async () => {
  if (window.__youtifySmokeStarted) return;
  window.__youtifySmokeStarted = true;
  try {
    const version = await window.api.appVersion();
    if (version !== window.__youtifyTestVersion) throw new Error("Wrong version: " + version);
    const { loadTrackRanker, sortTracksByPopularity } = await import("./assets/track-ranker.js");
    await loadTrackRanker();
    const tracks = [{ id: "one", plays: 1 }, { id: "two", plays: 2 }, { id: "three", plays: 1 }];
    if (sortTracksByPopularity(tracks, "plays").map(track => track.id).join() !== "two,one,three") {
      throw new Error("Unexpected popularity order");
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
