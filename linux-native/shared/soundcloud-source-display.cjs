"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let code = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function replace(source, before, after) {
  if (!source.includes(before)) throw new Error("Missing SoundCloud source anchor: " + before);
  return source.replace(before, () => after);
}

code = replace(code, 'async function findOfficialSoundCloudAlternate(track) {', `const soundCloudPreviewTracks = [
  { artist: "Nirvana", title: "Something In The Way", url: "https://soundcloud.com/nirvana/something-in-the-way-album" },
  { artist: "Nirvana", title: "Lithium", url: "https://soundcloud.com/nirvana/lithium" }
];
function soundCloudSourceForTrack(track) {
  const linked = officialSoundCloudRecording(track);
  if (linked) return { url: linked, preview: false };
  if (!track?.artist || !track.title || isLiveTrack(track) || api.isSelectedMusicEdit(track)) return null;
  const normalizedTitle = normalize(canonicalTitle(track.title));
  const sameTrack = candidate => artistProfileKey(candidate.artist) === artistProfileKey(track.artist) &&
    normalize(canonicalTitle(candidate.title)) === normalizedTitle;
  const published = verifiedSoundCloudAlternates.find(sameTrack);
  if (published) return { url: published.soundCloudUrl, preview: false };
  const preview = soundCloudPreviewTracks.find(sameTrack);
  return preview ? { url: preview.url, preview: true } : null;
}
function SoundCloudSourceChip({ source, active, play }) {
  if (!source) return null;
  return jsxRuntimeExports.jsx("button", {
    type: "button",
    className: "source-chip soundcloud" + (active ? " active" : ""),
    title: source.preview ? tr("SoundCloud · превью") : "SoundCloud",
    onClick: event => {
      event.stopPropagation();
      if (source.preview) void api.openExternal(source.url);
      else play("soundcloud");
    },
    children: "SC"
  });
}
async function findOfficialSoundCloudAlternate(track) {`);
code = replace(code,
  '    const soundCloudRecording = !skipWidget && prefer !== "spotify" ? officialSoundCloudRecording(track) : null;',
  `    const requestedSoundCloud = prefer === "soundcloud" ?
      soundCloudSourceForTrack(track) || (state.soundCloudRecording && state.current?.id === track.id ?
        { url: state.soundCloudRecording, preview: false } : null) : null;
    const soundCloudRecording = !skipWidget && prefer !== "spotify" && prefer !== "youtube"
      ? (requestedSoundCloud?.preview ? null : requestedSoundCloud?.url) || officialSoundCloudRecording(track)
      : null;`);

function editComponent(name, transform) {
  const start = code.indexOf("function " + name + "(");
  const end = code.indexOf("\nfunction ", start + 1);
  if (start < 0 || end < 0) throw new Error("Missing component: " + name);
  code = code.slice(0, start) + transform(code.slice(start, end)) + code.slice(end);
}

function handleActiveSource(source) {
  source = replace(source, '  const current = useStore((state) => state.current);',
    `  const current = useStore((state) => state.current);
  const soundCloudRecording = useStore(state => state.soundCloudRecording);
  const streamingPlatform = useStore(state => state.currentSource?.platform);
  const playingSource = soundCloudRecording ? "soundcloud" : streamingPlatform;
  const soundCloudSource = soundCloudSourceForTrack(track);`);
  return source.replaceAll('isCurrent && current?.platform ===', 'isCurrent && (playingSource || current?.platform) ===');
}

editComponent("TrackCard", source => {
  source = handleActiveSource(source);
  source = replace(source, `            track.platform === "soundcloud" && jsxRuntimeExports.jsx("button", {
              className: "source-chip", title: "SoundCloud", onClick: () => void play(track), children: "SC"
            }),`,
  `            jsxRuntimeExports.jsx(SoundCloudSourceChip, {
              source: isCurrent && soundCloudRecording ? { url: soundCloudRecording, preview: false } : soundCloudSource,
              active: isCurrent && playingSource === "soundcloud", play: prefer => void play(track, prefer) }),`);
  return source;
});
editComponent("TrackRow", source => {
  source = handleActiveSource(source);
  return replace(source, '/* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "track-sources", children: [',
    `/* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "track-sources", children: [
          jsxRuntimeExports.jsx(SoundCloudSourceChip, {
            source: isCurrent && soundCloudRecording ? { url: soundCloudRecording, preview: false } : soundCloudSource,
            active: isCurrent && playingSource === "soundcloud", play: handlePlay }),`);
});
fs.writeFileSync(file, code);
