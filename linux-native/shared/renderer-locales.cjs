"use strict";

const fs = require("node:fs");
const locales = require("./renderer-locales.json");
const file = process.argv[2];
let code = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
function replace(before, after) {
  if (!code.includes(before)) throw new Error("Missing renderer locale anchor: " + before);
  code = code.replace(before, () => after);
}
const additional = {
  "SoundCloud · превью": { en: "SoundCloud · preview", uk: "SoundCloud · уривок" },
  "Трек SoundCloud недоступен": { en: "SoundCloud track unavailable", uk: "Трек SoundCloud недоступний" },
  "Не удалось загрузить результаты SoundCloud": { en: "Could not load SoundCloud results", uk: "Не вдалося завантажити результати SoundCloud" },
  "Мой супермикс": { en: "My Supermix", uk: "Мій супермікс" },
  "Архивный микс": { en: "Archive Mix", uk: "Архівний мікс" },
  "Миксы для вас": { en: "Mixes for you", uk: "Мікси для вас" },
  "Загрузка…": { en: "Loading…", uk: "Завантаження…" },
  "Ничего не найдено": { en: "No results found", uk: "Нічого не знайдено" },
  "Ищем в SoundCloud…": { en: "Searching SoundCloud…", uk: "Шукаємо в SoundCloud…" },
  "Рекомендации": { en: "Recommendations", uk: "Рекомендації" },
  "Пока нет рекомендаций": { en: "No recommendations yet", uk: "Поки немає рекомендацій" }
};
replace("function translateSource(lang, source, ...args) {", `const EXTRA_LOCALES = ${JSON.stringify(locales)};
const APP_LANGUAGES = [["en","English"],["uk","Українська"],["ru","Русский"],["pl","Polski"],["de","Deutsch"],["es","Español"]];
for (const [label, variants] of Object.entries(${JSON.stringify(additional)})) SOURCE_TRANSLATIONS[label] ??= variants;
const pluralRules = new Map(APP_LANGUAGES.map(([language]) => [language, new Intl.PluralRules(language)]));
function translateSource(lang, source, ...args) {`);
replace('let template = lang === "ru" ? source : SOURCE_TRANSLATIONS[source]?.[lang] || source;',
  'let template = lang === "ru" ? source : EXTRA_LOCALES.source[lang]?.[source] ?? SOURCE_TRANSLATIONS[source]?.[lang] ?? SOURCE_TRANSLATIONS[source]?.en ?? source;');
const start = code.indexOf("    const n2 = Number(args[0]);", code.indexOf("function translateSource("));
const end = code.indexOf("\n  }", start);
if (start < 0 || end < 0) throw new Error("Plural resolver missing");
code = code.slice(0, start) + `    const category = (pluralRules.get(lang) || pluralRules.get("en")).select(args[0]);
    const forms = template.split("|");
    const index = category === "one" ? 0 : category === "few" && forms.length > 2 ? 1 : forms.length - 1;
    template = forms[index];` + code.slice(end);
replace('const template = lang === "en" ? pattern.en : pattern.uk;',
  'const template = EXTRA_LOCALES.patterns[lang]?.[MESSAGE_PATTERNS.indexOf(pattern)] || pattern[lang] || pattern.en;');
replace('return dict[lang]?.[key] || dict.en[key] || key;',
  'return EXTRA_LOCALES.dict[lang]?.[key] || dict[lang]?.[key] || dict.en[key] || key;');
replace(`[
          ["en", "English"],
          ["uk", tr("Українська")],
          ["ru", tr("Русский")]
        ].map(([value, label])`, "APP_LANGUAGES.map(([value, label])");

const oldButton = `        (soundCloudRecording || current.platform === "soundcloud") && jsxRuntimeExports.jsx(Mp3Button, {
          track: current, source: soundCloudRecording || current.soundCloudUrl || current.externalUrl
        }),
`;
replace(oldButton, "");
replace('function Mp3Button({ track, source })', 'function Mp3Button({ track, source, compact = false })');
replace('className: track ? "icon-button small" : "ghost-button",', 'className: track || compact ? "icon-button small" : "ghost-button",');
replace('track ? null : label]', 'track || compact ? null : label]');
replace('className: "player-right", children: [', `className: "player-right", children: [
      jsxRuntimeExports.jsx(Mp3Button, {
        compact: true,
        track: soundCloudRecording || current?.platform === "soundcloud" ? current : null,
        source: soundCloudRecording || current?.soundCloudUrl || current?.externalUrl
      }),`);
fs.writeFileSync(file, code);
