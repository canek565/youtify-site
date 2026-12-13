"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let code = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function replace(before, after) {
  if (!code.includes(before)) throw new Error("Missing SoundCloud preference anchor: " + before);
  code = code.replace(before, () => after);
}
replace('          ["deezer", "Deezer"]\n        ].map', '          ["deezer", "Deezer"],\n          ["soundcloud", "SoundCloud"]\n        ].map');
replace('const PREFERENCE_ORDER = ["auto", "youtube", "deezer"];',
  'const PREFERENCE_ORDER = ["auto", "youtube", "deezer", "soundcloud"];');
replace('  deezer: "Deezer"\n};\nconst PREFERENCE_ORDER',
  '  deezer: "Deezer",\n  soundcloud: "SoundCloud"\n};\nconst PREFERENCE_ORDER');
replace('config.platformPreference === "deezer" ? "Deezer" : "YouTube Music";',
  'config.platformPreference === "deezer" ? "Deezer" : config.platformPreference === "soundcloud" ? "SoundCloud" : "YouTube Music";');
replace('    const requestedSoundCloud = prefer === "soundcloud" ?',
  `    const preferSoundCloud = !skipWidget && !requestedLive &&
      (prefer === "soundcloud" || (!prefer && state.config.platformPreference === "soundcloud"));
    const requestedSoundCloud = preferSoundCloud ?`);
replace(`    if (soundCloudRecording) return startSoundCloud(soundCloudRecording);
    if (state.soundCloudRecording) set({ soundCloudRecording: null });
    const requestId = playbackEpoch(false, true);`, `    if (soundCloudRecording) return startSoundCloud(soundCloudRecording);
    if (state.soundCloudRecording) set({ soundCloudRecording: null });
    const requestId = playbackEpoch(false, true);
    const preferredRecording = preferSoundCloud && !requestedSoundCloud?.preview
      ? findOfficialSoundCloudAlternate(track) : null;
    if (preferredRecording) {
      cancelAudioSelection();
      set({ resolving: true, pendingTrackId: track.id });
      let timer;
      const source = await Promise.race([
        preferredRecording,
        new Promise(resolve => { timer = window.setTimeout(() => resolve(null), 1400); })
      ]).finally(() => window.clearTimeout(timer));
      if (requestId !== playbackEpoch()) return false;
      if (source) return startSoundCloud(source);
    }`);
replace('await findOfficialSoundCloudAlternate(track);',
  'await (preferredRecording || findOfficialSoundCloudAlternate(track));');
fs.writeFileSync(file, code);
