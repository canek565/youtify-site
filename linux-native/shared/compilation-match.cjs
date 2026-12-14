const fs=require('node:fs');
for(const file of process.argv.slice(2)){
 let t=fs.readFileSync(file,'utf8');
 const old='return !!key(a.album) && key(a.album)===key(b.album) && !!key(a.artist) && key(a.artist)===key(b.artist);';
 if(!t.includes(old))throw Error(file);
 t=t.replace(old,()=>`if(!key(a.artist)||key(a.artist)!==key(b.artist))return false;
 const catalog=t=>t.platform==="deezer" || String(t.id||"").startsWith("dz:");
 const studio=t=>t.musicVideoType==="MUSIC_VIDEO_TYPE_ATV";
 return (!!key(a.album) && key(a.album)===key(b.album)) ||
   (catalog(a)&&studio(b)) || (catalog(b)&&studio(a));`);
 t=t.replace("album: metadata.album || catalog?.album,","album: metadata.album || catalog?.album, musicVideoType: catalog?.musicVideoType,");
 fs.writeFileSync(file,t);
}
const bundle=process.argv[2];
const data=fs.readFileSync(bundle,'utf8');
const field="const expected = {\n    title: track.title, originalTitle: track.originalTitle";
if(!data.includes(field))throw Error('missing expected recording');
fs.writeFileSync(bundle,data.replace(field,field.replace("title: track.title","id: track.id, platform: track.platform, title: track.title")));
