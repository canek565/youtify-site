"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let source = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");

function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Missing recording anchor: " + before);
  source = source.replace(before, after);
}

replace('function compatibleCredits(a, b) {\n  return a.length > 0 && b.length > 0 &&\n    (a.every(name => b.includes(name)) || b.every(name => a.includes(name)));\n}', [
  'const backendTrackEngine = typeof module === "object" && typeof require === "function" ? require("./track-engine.cjs") : null;',
  'function recordingEngine() { return backendTrackEngine || globalThis[Symbol.for("youtify.track-engine")]; }',
  '',
  'function compareCredits(expected, candidate) {',
  '  const engine = recordingEngine();',
  '  const count = expected.length + candidate.length;',
  '  const pointer = count && engine?.prepare_recording_credits?.(count);',
  '  if (pointer) {',
  '    const ids = new Map();',
  '    const rows = new Uint32Array(engine.memory.buffer, pointer, count);',
  '    let index = 0;',
  '    for (const credits of [expected, candidate]) {',
  '      for (const name of credits) {',
  '        if (!ids.has(name)) ids.set(name, ids.size);',
  '        rows[index++] = ids.get(name);',
  '      }',
  '    }',
  '    return engine.compare_recording_credits(expected.length, candidate.length);',
  '  }',
  '  return Number(expected.every(name => candidate.includes(name))) |',
  '    (Number(candidate.every(name => expected.includes(name))) << 1);',
  '}',
  '',
  'function compatibleCredits(a, b) {',
  '  return a.length > 0 && b.length > 0 && compareCredits(a, b) !== 0;',
  '}',
  '',
  'function compatibleRecordingDuration(expected, candidate, live = false) {',
  '  if (!expected || !candidate) return true;',
  '  const engine = recordingEngine();',
  '  if (engine?.matches_recording_duration) return Boolean(engine.matches_recording_duration(expected, candidate, Number(live)));',
  '  if (!live) return Math.abs(candidate - expected) <= Math.max(3500, Math.min(12e3, expected * 0.07));',
  '  const shortest = Math.min(expected * 0.7, expected - 12e3);',
  '  const longest = expected + Math.max(90e3, expected * 0.5);',
  '  return !(candidate < shortest || candidate > longest);',
  '}'
].join("\n"));
replace('return !duration || !candidateDuration || Math.abs(candidateDuration - duration) <= Math.max(3500, Math.min(12e3, duration * 0.07));',
  'return compatibleRecordingDuration(duration, candidateDuration);');
replace('if (!trackCredits(expected).every(name => trackCredits(candidate).includes(name))) return false;',
  'if (!(compareCredits(trackCredits(expected), trackCredits(candidate)) & 1)) return false;');
replace('    if (expected.durationMs && candidate.durationMs) {\n' +
  '      const shortest = Math.min(expected.durationMs * 0.7, expected.durationMs - 12e3);\n' +
  '      const longest = expected.durationMs + Math.max(90e3, expected.durationMs * 0.5);\n' +
  '      if (candidate.durationMs < shortest || candidate.durationMs > longest) return false;\n    }',
  '    if (!compatibleRecordingDuration(expected.durationMs, candidate.durationMs, true)) return false;');

fs.writeFileSync(file, source);
