"use strict";

const fs = require("node:fs");
const bundle = process.argv[2];
const html = process.argv[3];
const source = fs.readFileSync(bundle, "utf8").replace(/\r\n/g, "\n");
const button = `      /* @__PURE__ */ jsxRuntimeExports.jsxs(
        "button",
        {
          className: \`nav-item \${view === "artist" ? "active" : ""}\`,
          onClick: () => onViewChange("home"),
          children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(MicVocal, { size: 20 }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: t2("artists") })
          ]
        }
      ),\n`;
const page = fs.readFileSync(html, "utf8");
const closingHead = "</head>";
if (source.split(button).length !== 2 || page.split(closingHead).length !== 2) {
  throw new Error("Sidebar or stylesheet anchor missing");
}
fs.writeFileSync(bundle, source.replace(button, ""));
fs.writeFileSync(html, page.replace(closingHead, '  <link rel="stylesheet" href="./assets/motion.css">\n  </head>'));
