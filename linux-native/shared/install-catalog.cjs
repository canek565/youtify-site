const fs=require("node:fs"),path=require("node:path");
const file=process.argv[2];
for(const name of ["catalog-backend.cjs","catalog-backend.wasm"]){
  fs.copyFileSync(path.join(__dirname,name),path.resolve(path.dirname(file),"..",name));
}
let t=fs.readFileSync(file,"utf8");
function after(anchor,code){
 if(t.split(anchor).length!==2)throw Error("Missing catalog hook "+anchor);
 t=t.replace(anchor,()=>anchor+"\n  "+code);
}
after("function mapVideoRenderers(renderers) {",`const mapped=require("../catalog-backend.cjs")(2,renderers);
  if(mapped)return mapped.map(t=>({...t,title:cleanTitle(t.originalTitle)}));`);
after("function mapMusicTracks(items, release) {",`const mapped=require("../catalog-backend.cjs")(1,items,{release});
  if(mapped)return mapped.map(t=>({...t,title:cleanTitle(t.originalTitle)}));`);
const start=t.indexOf("async function searchMusicArtists(query)");
const line=t.slice(start).split("\n").find(line=>line.includes("const items = await searchMusicCatalogItems("));
if(!line)throw Error("no artist hook");
after(line.trim(),`const mapped=require("../catalog-backend.cjs")(3,items);
  if(mapped)return mapped;`);
after("const term = key(phrase);",`const mapped=require("../catalog-backend.cjs")(4,items,{phrase:term});
  if(mapped)return mapped;`);
fs.writeFileSync(file,t);

const cached=fs.readFileSync(file,"utf8");
if(!cached.includes('const youtubeSearchCache = new Map();'))throw Error("Missing search cache");
fs.writeFileSync(file,cached.replace('const youtubeSearchCache = new Map();','const youtubeSearchCache = require("../catalog-backend.cjs").search;').replace(/^ +if \(youtubeSearchCache.size.*$/m,''));
