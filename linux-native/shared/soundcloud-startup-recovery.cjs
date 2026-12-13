"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let code = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const start = code.indexOf("function SoundCloudPlayer({");
const end = code.indexOf("\nfunction ", start + 1);
if (start < 0 || end < 0) throw new Error("Missing SoundCloud player");

const player = `function SoundCloudPlayer({ onProgress, onFinish }) {
  const recording = useStore(state => state.soundCloudRecording);
  const volume = useStore(state => state.volume);
  const frameRef = reactExports.useRef(null);
  const callbacks = reactExports.useRef({ onProgress, onFinish });
  callbacks.current = { onProgress, onFinish };
  reactExports.useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!recording || !frame) return;
    const send = (method, value) => sendSoundCloudCommand(method, value, frame);
    const events = ["play", "pause", "playProgress", "seek", "finish", "error"];
    let ready = false;
    let started = false;
    let reloaded = false;
    let abandoned = false;
    let waitingSince = performance.now();
    let lastPlay = -Infinity;

    const requestPlay = () => {
      if (!useStore.getState().playing) return;
      lastPlay = performance.now();
      send("play");
    };
    const initialize = () => {
      if (ready) return;
      ready = true;
      for (const event of events) send("addEventListener", event);
      const state = useStore.getState();
      send("setVolume", Math.round(state.volume * 100));
      if (state.progress > 0) send("seekTo", Math.round(state.progress * 1000));
      if (state.playing) requestPlay();
      else send("pause");
      send("getDuration");
    };
    const retry = () => {
      const state = useStore.getState();
      if (abandoned || !state.playing || state.soundCloudRecording !== recording || !state.current) return;
      if (!started && !reloaded) {
        reloaded = true;
        ready = false;
        waitingSince = performance.now();
        frame.src = frame.src;
        return;
      }
      abandoned = true;
      const track = state.current;
      send("pause");
      state.setPlaying(false);
      void api.discordActivity(null, false, 0);
      void state.play(track, "youtube", true, [], state.progress, true).then(playing => {
        const latest = useStore.getState();
        if (!playing && !latest.playing && !latest.resolving && latest.current?.id === track.id) {
          latest.showToast(tr("Не удалось запустить аудио"));
          if (latest.playlistId) void latest.next(true);
        }
      });
    };
    const receive = event => {
      if (abandoned || event.origin !== SOUNDCLOUD_WIDGET_ORIGIN || event.source !== frame.contentWindow ||
          useStore.getState().soundCloudRecording !== recording) return;
      let data;
      try { data = JSON.parse(event.data); } catch { return; }
      const { method, value } = data || {};
      if (method === "ready") initialize();
      if (method === "getDuration" && Number.isFinite(value) && value > 0) {
        initialize();
        useStore.getState().setDuration(value / 1000);
      }
      if (method === "play" && !useStore.getState().playing) send("pause");
      if (method === "error") retry();
      if (method === "pause" && started) {
        useStore.getState().setPlaying(false);
        void api.discordActivity(null, false, 0);
      }
      if ((method === "playProgress" || method === "seek") && Number.isFinite(value?.currentPosition)) {
        if (!started && method === "playProgress" && value.currentPosition > 0 && useStore.getState().playing) {
          started = true;
          useStore.setState(state => rememberPlayedTrack(state, state.current));
          void useStore.getState().loadRecommendations();
          if (++playsSinceMix >= 3) void useStore.getState().refreshHomeMix();
        }
        if (started || method === "seek") callbacks.current.onProgress(value.currentPosition / 1000);
      }
      if (method === "finish" && started) callbacks.current.onFinish();
    };
    window.addEventListener("message", receive);
    const poll = window.setInterval(() => {
      if (abandoned || started || useStore.getState().soundCloudRecording !== recording) return;
      if (!ready) send("getDuration");
      const now = performance.now();
      if (!useStore.getState().playing) {
        waitingSince = now;
        return;
      }
      if (now - waitingSince >= (reloaded ? 6500 : 4500)) retry();
      else if (ready && now - lastPlay >= 950) requestPlay();
    }, 250);
    return () => {
      window.clearInterval(poll);
      window.removeEventListener("message", receive);
    };
  }, [recording]);
  reactExports.useEffect(() => {
    if (recording) sendSoundCloudCommand("setVolume", Math.round(volume * 100), frameRef.current);
  }, [recording, volume]);
  if (!recording) return null;
  const params = new URLSearchParams({ url: recording, auto_play: "false", visual: "false", buying: "false", sharing: "false", download: "false" });
  return jsxRuntimeExports.jsx("iframe", { key: recording, ref: frameRef, className: "soundcloud-recording",
    src: SOUNDCLOUD_WIDGET_ORIGIN + "/player/?" + params, title: "SoundCloud", allow: "autoplay",
    tabIndex: -1, "aria-hidden": true, sandbox: "allow-scripts allow-same-origin" });
}
`;
fs.writeFileSync(file, code.slice(0, start) + player + code.slice(end));
