const fs=require("node:fs");
const [bundle,...files]=process.argv.slice(2);
function primaryCredit(t){
  const raw=String(t.artist||"").trim();
  const first=String(t.artistNames?.[0]?.name||t.artistNames?.[0]||"").trim();
  if(first && raw.startsWith(first+", "))return first;
  return raw;
}
for(const file of [...files,bundle]){
  let s=fs.readFileSync(file,"utf8");
  function change(from,to){
    if(s.split(from).length!==2)throw Error(file+" "+from);
    s=s.replace(from,()=>to);
  }
  change("function sameRelease(a,b){",primaryCredit.toString()+"\nfunction sameRelease(a,b){");
  change("if(!key(a.artist)||key(a.artist)!==key(b.artist))return false;",`if(!key(a.artist))return false;
 if(key(a.artist)!==key(b.artist)){
   if(key(primaryCredit(a))!==key(primaryCredit(b)) || !key(a.album) || key(a.album)!==key(b.album))return false;
   if(![a,b].some(t=>t.musicVideoType==="MUSIC_VIDEO_TYPE_ATV"))return false;
   if([a,b].every(t=>t.artistNames?.length>1))return false;
 }`);
  if(file===bundle){
    change(" add(track.artist);",` const combined=String(track.artist||"").trim();
 const listed=[track,track.youtubeRecording,source?.performers].map(t=>t?.artistNames)
   .find(list=>Array.isArray(list)&&list.length>1&&list.map(n=>n?.name||n).join(", ")===combined);
 if(listed)for(const n of listed)add(n?.name||n);
 else add(track.artist);`);
    change('void open(index?{artist:name,title:track.title,platform:"youtube",artistNames:[name]}:track)',`void open(index || track.artist!==name ? {artist:name,title:track.title,platform:"youtube",artistNames:[name],artistBrowseId:index?undefined:track.artistBrowseId}:track)`);
  }
  fs.writeFileSync(file,s);
}

