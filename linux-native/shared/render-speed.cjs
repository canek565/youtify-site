const fs=require("fs"),file=process.argv[2];
let s=fs.readFileSync(file,"utf8");
const check="const isLiked = liked.some((item) => sameLibraryRecording(item, track));";
if(s.split(check).length!==3)throw Error("Favorite checks changed");
for(const name of ["TrackCard","TrackRow"]){
  const start=s.indexOf("function "+name+"(");
  const pos=s.indexOf("track = localizeTrack(track);",start);
  if(start<0||pos<0||pos-start>400)throw Error(name);
  s=s.slice(0,pos)+"const originalTrack = track;\n  "+s.slice(pos);
}
s=s.replace("function sameLibraryRecording(",`// The store replaces the favorites array on edits and profile switches.
const favoriteIndexes = new WeakMap();
function favoriteMatch(liked, original, track) {
  let ids = favoriteIndexes.get(liked);
  if (!ids) {
    ids = new Set(liked.map(item => item.id));
    favoriteIndexes.set(liked,ids);
  }
  return reactExports.useMemo(() => ids.has(track.id) ||
    liked.some(item => sameLibraryRecording(item,track)),
    [liked,original,track.id,track.title,track.artist,track.durationMs]);
}
function sameLibraryRecording(`).replaceAll(check,"const isLiked = favoriteMatch(liked,originalTrack,track);");
fs.writeFileSync(file,s);
