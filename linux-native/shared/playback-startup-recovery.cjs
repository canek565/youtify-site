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
    }, 1600);`, `    let extended = false;
    const checkStartup = () => {
      const audio = audioRef.current;
      if (useStore.getState().currentSource !== currentSource || audio?.currentTime !== 0 || audio.readyState >= 3) return;
      // Only retry early on the first empty, unstarted stream.
      const retry = currentSource.refreshedStartup || currentSource.excluded?.length;
      const receiving = audio.readyState > 0 || audio.buffered.length > 0;
      if (!extended && !audio.error && audio.networkState === 2 && (receiving || retry)) {
        extended = true;
        timer = window.setTimeout(checkStartup, 1700);
        return;
      }
      recoverPlayback(audio);
    };
    let timer = window.setTimeout(checkStartup, currentSource?.refreshedStartup || currentSource?.excluded?.length ? 1600 : 650);`);
fs.writeFileSync(file, code);
