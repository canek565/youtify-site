const fs=require("fs"),file=process.argv[2];
let t=fs.readFileSync(file,"utf8");
function replace(a,b){
 if(t.split(a).length!==2)throw Error(a);
 t=t.replace(a,()=>b);
}
const code=`
const checkedSources=new Map(), queuedSources=new Map();
let activeChecks=0;
function sourceKeyForRow(track){
 return JSON.stringify([track.id,track.artist,track.title,track.album,track.durationMs]);
}
function checkedYouTube(track){
 const entry=checkedSources.get(sourceKeyForRow(track));
 return entry?.until>Date.now()?entry.recording:null;
}
function pumpSources(){
 while(activeChecks<2 && queuedSources.size){
   const [key,job]=queuedSources.entries().next().value;
   queuedSources.delete(key);
   if(!job.listeners.size)continue;
   const {track}=job;
   activeChecks++;
   const query=track.artist+" "+api.playbackTitle(track);
   const check=async()=>{
     const rows=await api.searchSongs(query,true);
     return rows.find(r=>r.youtubeId && r.musicVideoType==="MUSIC_VIDEO_TYPE_ATV" &&
       api.matchesPlaybackRecording(track,r,isLiveTrack(track)))||null;
   };
   check().then(recording=>{
     if(checkedSources.size>=600)checkedSources.delete(checkedSources.keys().next().value);
     checkedSources.set(key,{recording,until:Date.now()+(recording?1800000:60000)});
     for(const notify of job.listeners)notify(!!recording);
   }).catch(()=>{}).finally(()=>{activeChecks--;pumpSources()});
 }
}
function useRowSources(track,active){
 const ref=reactExports.useRef(null);
 const list=track.availableOn??[track.platform];
 const eligible=list.includes("deezer") && !list.includes("youtube") && !!track.artist && !!track.title;
 const key=eligible?sourceKeyForRow(track):"";
 const [,refresh]=reactExports.useReducer(x=>x+1,0);
 reactExports.useEffect(()=>{
   if(!key || !ref.current || checkedSources.get(key)?.until>Date.now())return;
   let timer,job;
   const notify=found=>{if(found)refresh()};
   const cancel=()=>{clearTimeout(timer);job?.listeners.delete(notify)};
   const schedule=()=>{
     cancel();
     timer=setTimeout(()=>{
       if(checkedSources.get(key)?.until>Date.now())return notify(!!checkedYouTube(track));
       job=queuedSources.get(key)||{track,listeners:new Set()};
       job.listeners.add(notify);
       queuedSources.set(key,job);
       pumpSources();
     },450);
   };
   if(typeof IntersectionObserver==="undefined"){schedule();return cancel}
   const observer=new IntersectionObserver(([entry])=>entry.isIntersecting?schedule():cancel());
   observer.observe(ref.current);
   return ()=>{observer.disconnect();cancel()};
 },[key]);
 return [ref,eligible && (active || track.youtubeId || checkedYouTube(track))?[...list,"youtube"]:list];
}
`;
const start='function TrackRow({ track, index, playlistRow, onPlay, onOpenTrackArtist, activeTrackId }) {';
replace(start,code+start);
replace('  const availableOn = track.availableOn ?? [track.platform];\n  const isLoadingThis', '  const [sourceRef,availableOn]=useRowSources(track,isCurrent && playingSource==="youtube");\n  const isLoadingThis');
replace('className: `track-row ${isCurrent','ref: sourceRef, className: `track-row ${isCurrent');
replace('return track.youtubeRecording?.youtubeId ? track.youtubeRecording : null;', 'return track.youtubeRecording?.youtubeId ? track.youtubeRecording : checkedYouTube(track);');
replace('if (prefer === "deezer") prefer = undefined;', 'if (prefer === "deezer") prefer = "youtube";');
fs.writeFileSync(file,t);
