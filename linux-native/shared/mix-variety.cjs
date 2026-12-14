const fs=require("node:fs");
const file=process.argv[2];
let src=fs.readFileSync(file,"utf8");
function replace(before,after){
  if(!before || src.split(before).length!==2)throw Error("Unexpected mix source");
  src=src.replace(before,()=>after);
}
const seeds=src.match(/    const rankedArtists = createMixPlanner\(signals\)[\s\S]*?seeds.push\([^\n]+;/)?.[0];
replace(seeds,`    const seedPlanner = createMixPlanner(signals);
    const seeds = seedPlanner.playlist(8,5,Math.floor(Math.random()*4294967296));
    if (!seeds.length && signals.length) seeds.push(...seedPlanner.tastes(8));`);
const catalog=src.match(/      catalogs.forEach\(\(catalog,i\) => \{[^}]+\}\);/)?.[0];
replace(catalog,"");
replace("tracks: select(25, 3)","tracks: archiveTracks");
replace("      const supermix = select(30, 0);",`      const archiveTracks = select(25, 3);
${catalog}
      const supermix = select(30, 0);`);
fs.writeFileSync(file,src);
