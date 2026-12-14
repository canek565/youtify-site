const fs=require("node:fs");
function batchLibrarySearch(state,key){
  const engine=playbackEngine();
  if(!engine?.library_matches)return null;
  const tracks=[...state.userData.recentTracks,...state.liked,...state.playlists.flatMap(list=>list.tracks)];
  if(!tracks.length)return [];
  const fields=[key];
  const words=s=>searchTrackWords(s).join("");
  for(const t of tracks){
    fields.push(String(t.id).replaceAll("\0",""),words(canonicalTitle(t.title)),
      words(canonicalArtist(t.artist)),words(trackAlbumName(t)));
  }
  const bytes=new TextEncoder().encode(fields.join("\0"));
  if(bytes.length>16777216)return null;
  const output=engine.prepare_library_items(32);
  const input=engine.prepare_library_search_text(bytes.length);
  if(!input||!output)return null;
  new Uint8Array(engine.memory.buffer,input,bytes.length).set(bytes);
  const count=engine.library_matches(bytes.length,32);
  if(count<0)return null;
  const indices=new Uint32Array(engine.memory.buffer,output,count*2);
  return Array.from({length:count},(_,i)=>tracks[indices[i*2]]);
}
function nativeTasteHistory(state,played,key){
  const engine=playbackEngine();
  if(!engine?.merge_taste_history)return null;
  const valid=t=>t?.artist && t.title;
  let saved;
  try{saved=JSON.parse(localStorage.getItem(key)||"[]")}catch{return null}
  if(!Array.isArray(saved))return null;
  saved=saved.filter(valid);
  const recent=(state.userData.recentTracks||[]).filter(valid);
  const tracks=saved.concat(recent);
  if(valid(played))tracks.push(played);
  const n=tracks.length;
  if(!n)return [];
  if(n>500000)return null;
  const ids=new Map();
  const values=new Uint32Array(n*2);
  tracks.forEach((t,i)=>{
    const id=playlistTrackIdentity(t);
    if(!ids.has(id))ids.set(id,ids.size);
    values[2*i]=ids.get(id);
    values[2*i+1]=Math.min(65535,Math.max(0,Number(t.plays)||0));
  });
  const ptr=engine.prepare_library_items(2*n+1);
  if(!ptr)return null;
  new Uint32Array(engine.memory.buffer,ptr,2*n).set(values);
  const size=engine.merge_taste_history(saved.length,recent.length,Boolean(valid(played)));
  if(size<0)return null;
  const rows=new Uint32Array(engine.memory.buffer,ptr,4*n+2);
  const compact=(index,plays)=>{
    const t=tracks[index];
    if(index<saved.length)return t;
    return {id:t.id,title:t.title,artist:t.artist,album:t.album,platform:t.platform,
      durationMs:t.durationMs,youtubeId:t.youtubeId,mixGenre:t.mixGenre,plays};
  };
  const storage=Array.from({length:size},(_,i)=>compact(rows[2*i],rows[2*i+1]));
  const history=Array.from({length:rows[n*4]},(_,i)=>{
    const j=(n+i)*2,index=rows[j],plays=rows[j+1];
    return i<recent.length?{...tracks[index],plays}:compact(index,plays);
  });
  try{localStorage.setItem(key,JSON.stringify(storage))}catch{}
  return history;
}
const file=process.argv[2];
let text=fs.readFileSync(file,"utf8");
function edit(marker,code){
  if(text.split(marker).length!==2)throw Error(marker);
  text=text.replace(marker,()=>code);
}
const search="function findLibrarySearchMatches(state, query) {";
edit(search,batchLibrarySearch.toString()+"\n"+nativeTasteHistory.toString()+"\n"+search);
const start='const key = searchTrackWords(stripStudioAnnotation(query)).join("");\n  if (!key) return [];';
edit(start,start+"\n  const batch=batchLibrarySearch(state,key);\n  if(batch!==null)return batch;");
const taste='const key="youtify-taste-v1:"+state.activeProfileId;';
edit(taste,taste+"\n  const native=nativeTasteHistory(state,played,key);\n  if(native!==null)return native;");
fs.writeFileSync(file,text);
