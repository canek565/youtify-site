"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let source = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");

function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Widget recovery anchor missing: " + before);
  source = source.replace(before, after);
}

replace('  play: async (track, prefer, inQueue, excluded = [], resumeAt = 0) => {',
  '  play: async (track, prefer, inQueue, excluded = [], resumeAt = 0, skipWidget = false) => {');
replace('const soundCloudRecording = prefer === "spotify" ? null : officialSoundCloudRecording(track);',
  'const soundCloudRecording = skipWidget || prefer === "spotify" ? null : officialSoundCloudRecording(track);');
replace('    let ready = false;\n    let remembered = false;', `    let ready = false;
    let remembered = false;
    let started = false;
    let recovered = false;
    let waitingSince = performance.now();
    const recover = () => {
      const state = useStore.getState();
      if (recovered || state.soundCloudRecording !== recording || !state.current) return;
      recovered = true;
      state.setPlaying(false);
      void api.discordActivity(null, false, 0);
      void state.play(state.current, "youtube", true, [], state.progress, true);
    };`);
replace(`      if (method === "pause" || method === "error") {
        const state = useStore.getState();
        state.setPlaying(false);
        void api.discordActivity(null, false, 0);
        if (method === "error") state.showToast(tr("Не удалось запустить аудио"));
      }
      if ((method === "playProgress" || method === "seek") && Number.isFinite(value?.currentPosition)) {
        callbacks.current.onProgress(value.currentPosition / 1000);
      }`, `      if (method === "error") recover();
      if (method === "pause" && started) {
        useStore.getState().setPlaying(false);
        void api.discordActivity(null, false, 0);
      }
      if ((method === "playProgress" || method === "seek") && Number.isFinite(value?.currentPosition)) {
        if (method === "playProgress" && value.currentPosition > 0) started = true;
        callbacks.current.onProgress(value.currentPosition / 1000);
      }`);
replace('    const poll = window.setInterval(() => { if (!ready) send("getDuration"); }, 300);', `    const poll = window.setInterval(() => {
      if (!ready) send("getDuration");
      if (started || recovered) return;
      if (!useStore.getState().playing) waitingSince = performance.now();
      else if (performance.now() - waitingSince >= 5000) recover();
    }, 300);`);
fs.writeFileSync(file, source);
