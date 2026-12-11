"use strict";

const fs = require("node:fs");
const path = process.argv[2];
let source = fs.readFileSync(path, "utf8").replaceAll("\r\n", "\n");
function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Missing profile backup anchor: " + before);
  source = source.replace(before, after);
}
source = 'import { validateProfileText, planProfileImport, removeLibraryTrack } from "./track-ranker.js";\n\n' + source;
replace('const platforms = ["youtube", "deezer", "spotify"];\n', '');
replace('typeof value === "string" && /^(?:https?:\\/\\/|data:image\\/(?:png|jpeg|webp|gif);base64,)/i.test(value)',
  'validateProfileText(value, 3)');
replace('!platforms.includes(track.platform)', '!validateProfileText(track.platform, 4)');
replace('track.availableOn.filter(source => platforms.includes(source))', 'track.availableOn.filter(source => validateProfileText(source, 4))');
replace('typeof track.externalUrl === "string" && /^https?:\\/\\//i.test(track.externalUrl)', 'validateProfileText(track.externalUrl, 2)');
replace('typeof track.youtubeId === "string" && /^[\\w-]{11}$/.test(track.youtubeId)', 'validateProfileText(track.youtubeId, 1)');
replace('/^#[\\da-f]{6}$/i.test(profile.color)', 'validateProfileText(String(profile.color), 0)');
replace('typeof artist.externalUrl === "string" && /^https?:\\/\\//i.test(artist.externalUrl)', 'validateProfileText(artist.externalUrl, 2)');
const start = source.indexOf("function mergeBackupItem(");
const end = source.indexOf("\nexport function restoreProfileBackup", start);
if (start < 0 || end < 0) throw new Error("Missing backup merge");
source = source.slice(0, start) + [
  'function mergeBackupItem(incoming, existing, prefix, normalize) {',
  '  const content = ({ id, ...data }) => JSON.stringify(data);',
  '  const fingerprint = content(incoming);',
  '  const decision = planProfileImport(incoming, existing, prefix, item => {',
  '    try { return content(normalize(item)) === fingerprint; }',
  '    catch { return false; }',
  '  });',
  '  if (decision >= 0) return existing[decision];',
  '  if (decision === -1) return { ...incoming };',
  '  return { ...incoming, id: prefix + "-imported-" + crypto.randomUUID() };',
  '}',
  ''
].join("\n") + source.slice(end);
replace('const profiles = [profile, ...existingProfiles.filter(item => item.id !== profile.id)];',
  'const profiles = [profile, ...removeLibraryTrack(existingProfiles, profile.id)];');
fs.writeFileSync(path, source);
