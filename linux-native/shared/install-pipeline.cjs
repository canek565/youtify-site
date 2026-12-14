const fs = require("node:fs");
const file = process.argv[2];
let code = fs.readFileSync(file,"utf8").replaceAll("\r\n","\n");
function edit(before,after,count=1) {
  if(code.split(before).length!==count+1) throw Error("Unexpected search pipeline hook "+before);
  code=code.replaceAll(before,()=>after);
}
edit("if(mapped)return mapped.map(t=>({...t,title:cleanTitle(t.originalTitle)}));","if(mapped)return mapped;",2);
edit("data = extractMusicData(response.body);",`const tracks = require("../catalog-backend.cjs")(7,response.body);
    if (tracks) return tracks;
    data = extractMusicData(response.body);`);
edit("data = await response.text();",`data = await response.text();
    const tracks = require("../catalog-backend.cjs")(8,data);
    if (tracks) return tracks;`);
edit("collectRenderers(data, renderers);",`const tracks = require("../catalog-backend.cjs")(9,data);
  if (tracks) return tracks;
  collectRenderers(data, renderers);`);
// Keep identity and playability checks before format selection.
edit("details?.videoId !== id || !verify(details)) return [];",`details?.videoId !== id || !verify(details)) return [];
  const audio = require("../catalog-backend.cjs")(10,{streamingData:data.streamingData});
  if (audio) return selectAudioFormats(audio,"audio/mp4");`);
fs.writeFileSync(file,code);
