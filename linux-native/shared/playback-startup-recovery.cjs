"use strict";

const fs = require("node:fs");
const [file] = process.argv.slice(2);
let code = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function replace(before, after) {
  if (!code.includes(before)) throw new Error("Playback startup recovery anchor missing: " + before);
  code = code.replace(before, () => after);
}

replace("resumeAt = 0, skipWidget = false) => {", "resumeAt = 0, skipWidget = false, refreshedStartup = false) => {");
const sourceFields = code.includes("trackKey: key, requestedAt, excluded, resumeAt },")
  ? "trackKey: key, requestedAt, excluded, resumeAt" : "trackKey: key, excluded, resumeAt";
replace("currentSource: { ...source, requestId, " + sourceFields + " },",
  "currentSource: { ...source, requestId, " + sourceFields + ", refreshedStartup },");
replace('    const excluded = [...(source.excluded || []), source.youtubeId].filter(Boolean);',
  `    const position = recoverAudioPosition(audio.currentTime, state.progress, audio.duration);
    const refreshRecording = !source.refreshedStartup && position === 0 && (!audio.error || audio.error.code === 2);
    const excluded = refreshRecording ? (source.excluded || []) : [...(source.excluded || []), source.youtubeId].filter(Boolean);`);
replace('excluded, recoverAudioPosition(audio.currentTime, state.progress, audio.duration)).then',
  'excluded, position, false, source.refreshedStartup || refreshRecording).then');
replace(`    const timer = window.setTimeout(() => {
      const audio = audioRef.current;
      if (useStore.getState().currentSource === currentSource && audio?.currentTime === 0 && audio.readyState < 3) {
        recoverPlayback(audio);
      }
    }, 1600);`, `    const monitor = playbackEngine()?.startup_monitor;
    const retry = Boolean(currentSource.refreshedStartup || currentSource.excluded?.length);
    let phase = 1;
    const checkStartup = () => {
      const audio = audioRef.current;
      if (!audio || useStore.getState().currentSource !== currentSource) return;
      const delay = monitor ? monitor(phase, retry, true, audio.currentTime, audio.readyState,
        audio.buffered.length > 0, audio.networkState === 2, Boolean(audio.error))
        : (audio.currentTime === 0 && audio.readyState < 3 ? -1 : 0);
      if (delay > 0) {
        phase = 2;
        timer = window.setTimeout(checkStartup, delay);
      } else if (delay < 0) recoverPlayback(audio);
    };
    let timer = window.setTimeout(checkStartup, monitor ? monitor(0, retry, true, 0, 0, false, false, false) : 1600);`);
fs.writeFileSync(file, code);
