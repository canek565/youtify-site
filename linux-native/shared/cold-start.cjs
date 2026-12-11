"use strict";

const fs = require("node:fs");
const [backendFile, rendererFile, bridgeFile, target, recordingFile] = process.argv.slice(2);
const linux = target === "linux";
const read = file => fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");

function replace(source, before, after) {
  if (source.split(before).length !== 2) throw new Error("Missing cold-start anchor: " + before);
  return source.replace(before, after);
}

let backend = read(backendFile);
backend = replace(backend, 'firstResponsiveFormat, extractorHedgeDelay } = require("../audio-format.cjs");',
  'firstResponsiveFormat, extractorHedgeDelay, waitForAudioBytes } = require("../audio-format.cjs");');
const probeStart = backend.indexOf("async function verifyPlayableStream(");
const probeEnd = backend.indexOf("\nconst directPlayerUserAgent", probeStart);
if (probeStart < 0 || probeEnd < 0) throw new Error("Missing audio probe");
const timerLine = '    const timer = setTimeout(() => detachPreparedAudio(target)?.destroy(), ';
backend = backend.slice(0, probeStart) + replace(backend.slice(probeStart, probeEnd), timerLine,
  '    await waitForAudioBytes(response, connection.signal);\n' + timerLine) + backend.slice(probeEnd);
backend = replace(backend,
  'desktop.ipcMain.handle("search:songs", async (_event, query) => {',
  'desktop.ipcMain.handle("search:songs", async (_event, query, forPlayback) => {\n' +
  '    if (forPlayback === true && typeof query === "string" && query.trim() && query.length <= 300) {\n' +
  '      void ' + (linux ? 'getDirectVisitor()' : 'getApiKey()') + '.catch(() => {});\n    }');
let renderer = read(rendererFile);
if (linux) {
  renderer = replace(renderer, 'const songs = query ? api.searchSongs(query).catch(() => []) : Promise.resolve([]);',
    'const songs = query ? api.searchSongs(query, true).catch(() => []) : Promise.resolve([]);');
} else {
  backend = replace(backend,
    'const { studioOnly, musicVideoType, channelVerified, expected, liveFallback, selectedEdit } = options ?? {};',
    'const { studioOnly, musicVideoType, channelVerified, expected, liveFallback = false, selectedEdit, catalog } = options ?? {};\n' +
    '  const candidate = catalog?.youtubeId === id ? catalog : null;');
  backend = replace(backend, 'matchesStreamMetadata(expected, metadata, liveFallback)',
    'matchesStreamMetadata(expected, metadata, liveFallback, candidate)');
  renderer = replace(renderer, 'channelVerified: candidate.channelVerified, expected: recording',
    'channelVerified: candidate.channelVerified, expected: recording, catalog: candidate');
  renderer = replace(renderer, 'songs.set(phrase, api.searchSongs(phrase).catch(() => []))',
    'songs.set(phrase, api.searchSongs(phrase, true).catch(() => []))');
  let recording = read(recordingFile);
  recording = replace(recording, 'function matchesStreamMetadata(expected, metadata, liveFallback) {',
    'function matchesStreamMetadata(expected, metadata, liveFallback, catalog) {');
  recording = replace(recording, '  return liveFallback === undefined\n    ? matchesRecording(expected, candidate)\n    : matchesPlaybackRecording(expected, candidate, liveFallback);', [
    '  if (liveFallback === undefined) return matchesRecording(expected, candidate);',
    '  if (matchesPlaybackRecording(expected, candidate, liveFallback)) return true;',
    '  // A label can be listed as the player author for the exact same catalogue Art Track.',
    '  if (liveFallback || candidate.isLive || catalog?.musicVideoType !== "MUSIC_VIDEO_TYPE_ATV" ||',
    '      !matchesPlaybackRecording(expected, catalog, false) || creditedArtist || candidate.artistNames.length) return false;',
    '  const durationMs = Number(isLiveTrack(expected) ? catalog.durationMs : expected.durationMs || catalog.durationMs);',
    '  return Boolean(durationMs && candidate.durationMs &&',
    '    matchesRecording({ ...catalog, durationMs }, { ...candidate, artist: catalog.artist }));'
  ].join("\n"));
  fs.writeFileSync(recordingFile, recording);
}

const lookup = linux
  ? 'const playable = await findPlayableRecording(track, allowLive, excluded, selection, requestedLive);'
  : 'const playable = await findPlayableRecording(track, excluded, studioOnly, selection, requestedLive);';
renderer = replace(renderer, lookup, lookup + '\n      if (playable) void api.cancelYoutubeStream(selection.token).catch(() => {});');
renderer = replace(renderer, 'audio?.currentTime === 0 && audio.readyState < 3) {\n        recoverPlayback(audio);\n      }\n    }, ' +
  (linux ? '12000' : '2800') + ');',
  'audio?.currentTime === 0 && audio.readyState < 3) {\n        recoverPlayback(audio);\n      }\n    }, 1600);');

const bridge = read(bridgeFile);
const ipc = linux ? "ipcRenderer" : "electron.ipcRenderer";
const patchedBridge = replace(bridge,
  'searchSongs: (query) => ' + ipc + '.invoke("search:songs", query),',
  'searchSongs: (query, forPlayback = false) => ' + ipc + '.invoke("search:songs", query, forPlayback),');
fs.writeFileSync(bridgeFile, patchedBridge);
fs.writeFileSync(backendFile, backend);
fs.writeFileSync(rendererFile, renderer);
