"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(process.argv[2], "utf8");
function block(from, to) {
  const first = source.indexOf(from), last = source.indexOf(to, first);
  assert.ok(first >= 0 && last > first);
  return source.slice(first, last);
}
const labels = vm.runInNewContext(
  block("const SOURCE_TRANSLATIONS =", "function translateMessage(") +
  block("function localizedMixName(", "function Home(") + "\nlocalizedMixName"
);
const expected = { en: "My Supermix", uk: "Мій супермікс", ru: "Мой супермикс", pl: "Mój supermiks", de: "Mein Supermix", es: "Mi supermezcla" };
for (const [language, title] of Object.entries(expected)) {
  assert.equal(labels({ id: "supermix", name: "stale" }, language), title);
  assert.equal(labels({ id: "artist-queue:discovery-supermix", name: "stale" }, language), title);
  assert.notEqual(labels({ id: "archive", name: "stale" }, language), "stale");
  assert.equal(labels({ id: "artist:nirvana", name: "Nirvana" }, language), "Nirvana");
}
assert.ok(source.includes('["soundcloud", "SoundCloud"]'));
assert.ok(source.includes('const PREFERENCE_ORDER = ["auto", "youtube", "deezer", "soundcloud"];'));
console.log("Mix names follow all six languages and SoundCloud is listed as a source.");
