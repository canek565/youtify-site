const fs=require("node:fs"),path=require("node:path");
const dir=process.argv[2];
const sc=path.join(dir,"soundcloud-catalog.cjs");
let src=fs.readFileSync(sc,"utf8");
const start=src.indexOf("  return tracks.flatMap(track => {");
const end=src.indexOf("\n}",start);
if(start<0||end<0)throw Error("soundcloud adapter");
fs.writeFileSync(sc,src.slice(0,start)+`  const rows=[];
  for(const t of tracks){
    const url=soundCloudUrl(t?.permalink_url);
    if(!url || url.hostname!=="soundcloud.com")continue;
    rows.push({url:url.href,title:t.title,user:{username:t.user?.username,verified:t.user?.verified},
      access:t.access,duration:t.duration,avatar:artworkUrl(t.user?.avatar_url),cover:artworkUrl(t.artwork_url)});
  }
  return require("./release-cache.cjs").processRows(2,rows);`+src.slice(end));
