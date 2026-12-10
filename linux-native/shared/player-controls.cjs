"use strict";

const fs = require("node:fs");
const file = process.argv[2];
const source = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const control = /,\n      \/\* @__PURE__ \*\/ jsxRuntimeExports\.jsx\("button", \{ className: "icon-button", title: tr\("Развернуть"\),[^\n]+\)/g;
const icon = /^const Maximize2 = createLucideIcon\("Maximize2", \[\n(?:  [^\n]+\n)+\]\);\n/gm;
const label = /^  "Развернуть": \{ en: "Expand", uk: "Розгорнути" \},\n/gm;
for (const anchor of [control, icon, label]) {
  if ([...source.matchAll(anchor)].length !== 1) throw new Error("Expand button migration anchor missing or duplicated");
}
fs.writeFileSync(file, source.replace(control, "").replace(icon, "").replace(label, ""));
