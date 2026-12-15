const fs=require("node:fs");
function batchLibrarySearch(state,key){
  const engine=playbackEngine();
  if(!engine?.search_library_index)return null;
  const groups=[state.userData.recentTracks,state.liked];
  for(const playlist of state.playlists)groups.push(playlist.tracks);
  let count=0;
  for(const group of groups)count+=group.length;
  const previous=batchLibrarySearch.snapshot;
  function release(){
    clearTimeout(batchLibrarySearch.timer);
    batchLibrarySearch.snapshot=null;
    engine.clear_library_index();
  }
  if(!count||count>65536){release();return count?null:[];}
  const encoder=new TextEncoder();
  function unchanged(){
    if(!previous||previous.engine!==engine||previous.profile!==state.activeProfileId||previous.fields.length!==count*5)return false;
    let i=0;
    const f=previous.fields;
    for(const group of groups)for(let j=0;j<group.length;j++){
      const t=group[j];
      if(f[i++]!==t.id||f[i++]!==t.title||f[i++]!==t.artist||f[i++]!==t.album||f[i++]!==t.youtubeRecording?.album)return false;
    }
    return true;
  }
  if(!unchanged()){
    release();
    const fields=new Array(count*5);
    const words=s=>searchTrackWords(s).join("");
    let chunk="",i=0;
    function flush(){
      if(!chunk)return true;
      const bytes=encoder.encode(chunk);
      chunk="";
      const ptr=engine.append_library_bytes(bytes.length);
      if(!ptr)return false;
      new Uint8Array(engine.memory.buffer,ptr,bytes.length).set(bytes);
      return true;
    }
    for(const group of groups)for(const t of group){
      fields[i++]=t.id;fields[i++]=t.title;fields[i++]=t.artist;fields[i++]=t.album;fields[i++]=t.youtubeRecording?.album;
      chunk+=String(t.id).replaceAll("\0","")+"\0"+words(canonicalTitle(t.title))+"\0"+
        words(canonicalArtist(t.artist))+"\0"+words(trackAlbumName(t))+"\0";
      if(chunk.length>=16384&&!flush()){release();return null;}
    }
    if(!flush()||!engine.finish_library_index(count)){release();return null;}
    batchLibrarySearch.snapshot={engine,profile:state.activeProfileId,fields};
  }
  clearTimeout(batchLibrarySearch.timer);
  batchLibrarySearch.timer=setTimeout(release,30000);
  const bytes=encoder.encode(key);
  const output=engine.prepare_library_items(32);
  const input=engine.prepare_library_search_text(bytes.length);
  if(!input||!output)return null;
  new Uint8Array(engine.memory.buffer,input,bytes.length).set(bytes);
  const size=engine.search_library_index(bytes.length,32);
  if(size<0)return null;
  const indices=new Uint32Array(engine.memory.buffer,output,size*2);
  const result=[];
  let group=0,base=0;
  for(let i=0;i<size;i++){
    const row=indices[2*i];
    while(row>=base+groups[group].length)base+=groups[group++].length;
    result.push(groups[group][row-base]);
  }
  return result;
}
function nativeTasteHistory(state,played,key){
  const engine=playbackEngine();
  if(!engine?.merge_taste_history)return null;
  const valid=t=>t?.artist && t.title;
  let saved,raw;
  try{raw=localStorage.getItem(key)||"[]";saved=JSON.parse(raw)}catch{return null}
  if(!Array.isArray(saved))return null;
  const savedCount=saved.length;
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
  const changed=!engine.search_library_index || savedCount!==saved.length || rows[n*4+1];
  if(changed){
    const storage=Array.from({length:size},(_,i)=>compact(rows[2*i],rows[2*i+1]));
    try{const json=JSON.stringify(storage);if(json!==raw)localStorage.setItem(key,json)}catch{}
  }
  const history=Array.from({length:rows[n*4]},(_,i)=>{
    const j=(n+i)*2,index=rows[j],plays=rows[j+1];
    return i<recent.length?{...tracks[index],plays}:compact(index,plays);
  });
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
