const fs = require("node:fs");
const file = process.argv[2];
let code = fs.readFileSync(file, "utf8").replaceAll("\r\n","\n");
function replace(before, after, count=1) {
  if (code.split(before).length !== count+1) throw Error("Unexpected catalog hook " + before);
  code = code.replaceAll(before, () => after);
}
replace("function collectRenderers(value, output) {", `function collectRenderers(value, output) {
  const result = require("../catalog-backend.cjs")(6,value);
  if (result) { for (const row of result) output.push(row); return; }
  collectVideoFallback(value,output);
}
function collectVideoFallback(value, output) {`);
replace("collectRenderers(item, output);","collectVideoFallback(item, output);");
replace("function collectMusicItems(value, output) {", `function collectMusicItems(value, output) {
  const result = require("../catalog-backend.cjs")(5,value);
  if (result) { for (const row of result) output.push(row); return; }
  collectMusicFallback(typeof value === "string" ? JSON.parse(value) : value,output);
}
function collectMusicFallback(value, output) {`);
replace("collectMusicItems(item, output);","collectMusicFallback(item, output);");
replace("collectMusicItems(await response.json(), items);","collectMusicItems(await response.text(), items);",2);
replace("data = await response.json();\n  } else {\n    const url = `https://music.youtube.com/search", "data = await response.text();\n  } else {\n    const url = `https://music.youtube.com/search");
fs.writeFileSync(file,code);
