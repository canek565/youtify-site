"use strict";

const fs = require("node:fs");
const [backend, renderer] = process.argv.slice(2);
const read = file => fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function replace(code, before, after) {
  if (!code.includes(before)) throw new Error("Missing official source anchor: " + before);
  return code.replace(before, () => after);
}
const catalog = require("node:path").resolve(require("node:path").dirname(backend), "../soundcloud-catalog.cjs");
let metadata = read(catalog);
metadata = replace(metadata, "durationMs:Number(track.duration) || 0", "durationMs:Number(track.duration) || 0, verifiedUploader:track.user.verified === true");
fs.writeFileSync(catalog, metadata);

let code = read(renderer);
const update = (before, after) => { code = replace(code, before, after); };
update('function officialSoundCloudRecording(track) {', `const verifiedSoundCloudAlternates = [
  { artist: "M83", title: "Midnight City", durationMs: 244000,
    soundCloudUrl: "https://soundcloud.com/m83/midnight-city", platform: "soundcloud" }
];
async function findOfficialSoundCloudAlternate(track) {
  if (!track.artist || !track.title || isLiveTrack(track) || api.isSelectedMusicEdit(track)) return null;
  const exact = candidate => api.matchesPlaybackRecording(track, candidate, false);
  const known = verifiedSoundCloudAlternates.find(exact);
  if (known) return officialSoundCloudRecording(known);
  const candidates = await api.searchSongs(track.artist + " " + api.playbackTitle(track), "soundcloud").catch(() => []);
  const verified = candidates.find(candidate => candidate.verifiedUploader && candidate.durationMs > 0 && exact(candidate));
  return verified ? officialSoundCloudRecording(verified) : null;
}
function officialSoundCloudRecording(track) {`);

const start = code.indexOf('    const soundCloudRecording = ', code.indexOf('  play: async'));
const end = code.indexOf('    if (state.soundCloudRecording) set({ soundCloudRecording: null });', start);
if (start < 0 || end < 0) throw new Error("Missing SoundCloud routing");
code = code.slice(0, start) + `    const startSoundCloud = soundCloudRecording => {
      playbackEpoch(false, true);
      cancelAudioSelection();
      if (state.soundCloudRecording === soundCloudRecording && state.current?.id === track.id) {
        set({ playing: true, resolving: false, pendingTrackId: null });
        sendSoundCloudCommand("play");
      } else {
        set({ current: track, currentSource: null, playing: true, resolving: false, pendingTrackId: null,
          progress: resumeAt, duration: track.durationMs / 1000, soundCloudRecording });
      }
      return true;
    };
    const soundCloudRecording = !skipWidget && prefer !== "spotify" ? officialSoundCloudRecording(track) : null;
    if (soundCloudRecording) return startSoundCloud(soundCloudRecording);
` + code.slice(end);
if (!code.includes("resumeAt = 0, skipWidget = false")) {
  update('excluded = [], resumeAt = 0) => {', 'excluded = [], resumeAt = 0, skipWidget = false) => {');
}
update(`    if (commit === 1) {
      start(full);
      return true;
    }
`, `    if (commit === 1) {
      start(full);
      return true;
    }
    if (!skipWidget && !requestedLive && prefer !== "spotify" && track.platform !== "soundcloud") {
      const alternate = await findOfficialSoundCloudAlternate(track);
      if (requestId !== playbackEpoch()) return false;
      if (alternate) return startSoundCloud(alternate);
    }
`);
const widgetStart = code.indexOf('function SoundCloudPlayer(');
const widgetEnd = code.indexOf('\nfunction ', widgetStart + 1);
let widget = code.slice(widgetStart, widgetEnd);
widget = widget.replace('state.current.platform === "soundcloud"', 'state.current.platform === "soundcloud" || verifiedSoundCloudAlternates.some(track => track.soundCloudUrl === recording)');
widget = widget.replace('state.current?.platform === "soundcloud" && state.playlistId', 'state.playlistId');
code = code.slice(0, widgetStart) + widget + code.slice(widgetEnd);
fs.writeFileSync(renderer, code);
