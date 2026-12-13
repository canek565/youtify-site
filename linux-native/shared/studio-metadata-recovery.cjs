"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let code = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");

function replace(before, after) {
  if (!code.includes(before)) throw new Error("Missing studio recovery anchor: " + before);
  code = code.replace(before, () => after);
}

replace("function rankPlaybackCandidates(", String.raw`function correctedStudioCandidates(track, candidates) {
  if (isLiveTrack(track) || api.isSelectedMusicEdit(track)) return [];
  const alternate = /\b(?:live|remix|mix|edit|version|cover|karaoke|instrumental|acoustic|demo|remaster(?:ed)?|sped|slowed|re-recorded)\b/iu;
  const title = api.playbackTitle(track);
  if (!title || alternate.test(title)) return [];
  const matches = candidates.filter(candidate => {
    if (!candidate.youtubeId || candidate.musicVideoType !== "MUSIC_VIDEO_TYPE_ATV" ||
        !candidate.durationMs || isLiveTrack(candidate) || api.isSelectedMusicEdit(candidate)) return false;
    const fullTitle = api.playbackTitle(candidate);
    const suffix = fullTitle.match(/^(.*?)\s+\(([^()]+)\)$/u);
    if (alternate.test(fullTitle)) return false;
    const expected = { ...track, durationMs: 0 };
    if (api.matchesPlaybackRecording(expected, candidate, false)) return true;
    if (!suffix || normalize(suffix[1]) !== normalize(title)) return false;
    return api.matchesPlaybackRecording({ ...expected, title: candidate.title, originalTitle: candidate.originalTitle }, candidate, false);
  });
  const album = normalize(trackAlbumName(track));
  const eligible = album ? matches.filter(candidate => normalize(trackAlbumName(candidate)) === album) : matches;
  const keys = new Set(eligible.map(candidate => api.recordingIdentity(candidate)[0]));
  if (keys.size !== 1 || eligible.some(candidate => Math.abs(candidate.durationMs - eligible[0].durationMs) > 3500)) return [];
  return eligible;
}
function rankPlaybackCandidates(`);

const corrected = '{ ...expected, title: candidate.title, originalTitle: candidate.originalTitle, durationMs: candidate.durationMs || 0 }';
if (code.includes("const recording = useAlbumLength ?")) {
  replace("{ ...expected, durationMs: candidate.durationMs || 0 } : expected", corrected + " : expected");
  replace("const tryRanked = (candidates, liveFallback, useAlbumLength = false) => {\n    const ranked =",
    'const tryRanked = (candidates, liveFallback, useAlbumLength = false, correctedMetadata = false) => {\n    const ranked = correctedMetadata ? candidates :');
  replace('const eligible = recoverLength ? candidates.filter(candidate => canRecoverStudioLength(track, candidate))',
    'const eligible = recoverLength ? [...new Set([...candidates.filter(candidate => canRecoverStudioLength(track, candidate)), ...correctedStudioCandidates(track, candidates)])]');
  replace('return tryRanked(eligible, false, needsAlbumLength || recoverLength);',
    'return tryRanked(eligible, false, needsAlbumLength || recoverLength, recoverLength);');
} else {
  replace("{ ...expected, durationMs: candidate.durationMs || 0 } : expected", corrected + " : expected");
  replace(`    const candidates = (await lookup(query)).filter(candidate =>
      !excluded.includes(candidate.youtubeId) && (!useAlbumLength || candidate.musicVideoType === "MUSIC_VIDEO_TYPE_ATV") &&
      (!recoverLength || canRecoverStudioLength(track, candidate)));
    const ranked = rankPlaybackCandidates`, `    const available = (await lookup(query)).filter(candidate =>
      !excluded.includes(candidate.youtubeId) && (!useAlbumLength || candidate.musicVideoType === "MUSIC_VIDEO_TYPE_ATV"));
    const candidates = recoverLength ? [...new Set([...available.filter(candidate => canRecoverStudioLength(track, candidate)), ...correctedStudioCandidates(track, available)])] : available;
    const ranked = recoverLength ? candidates : rankPlaybackCandidates`);
}

const args = code.includes("const full = await resolveYoutube(track, excluded, false, requestedLive);") ? "track, excluded, false, requestedLive" : "track, excluded, requestedLive";
replace("    const full = await resolveYoutube(" + args + ");", `    const fallback = !skipWidget && !requestedLive && !prefer
      ? verifiedSoundCloudAlternates.find(candidate => api.matchesPlaybackRecording(track, candidate, false))
      : null;
    const youtube = resolveYoutube(${args});
    let timeout;
    const full = await (fallback
      ? Promise.race([youtube, new Promise(resolve => { timeout = window.setTimeout(() => resolve(null), 3500); })])
      : youtube).finally(() => window.clearTimeout(timeout));`);
replace('    if (!skipWidget && !requestedLive && prefer !== "spotify" && track.platform !== "soundcloud") {\n      const alternate = await findOfficialSoundCloudAlternate(track);',
  '    if (!skipWidget && !requestedLive && prefer !== "spotify" && track.platform !== "soundcloud") {\n      const alternate = fallback ? officialSoundCloudRecording(fallback) : await findOfficialSoundCloudAlternate(track);');

fs.writeFileSync(file, code);
