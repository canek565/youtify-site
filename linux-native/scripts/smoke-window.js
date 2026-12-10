(async () => {
  if (window.__youtifySmokeStarted) return;
  window.__youtifySmokeStarted = true;
  try {
    const version = await window.api.appVersion();
    if (version !== "0.6.3.1") throw new Error("Wrong version: " + version);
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
