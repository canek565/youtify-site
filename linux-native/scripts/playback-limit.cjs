const fs=require("fs"), file=process.argv[2];
let js=fs.readFileSync(file,"utf8");
if(js.includes("function blockedRecording("))process.exit(0);
function insert(mark,extra){
 if(js.split(mark).length!==2)throw Error(mark);
 js=js.replace(mark,()=>mark+"\n"+extra);
}
const helper=String.raw`
function blockedRecording(t){
 const norm=v=>String(v||"").normalize("NFKC").trim().toLowerCase();
 return norm(t?.artist).replace(/\s*-\s*topic$/,"")==="madk1d" &&
 norm(t?.title).replace(/^madk1d\s*[-–—]\s*/,"")==="династия";
}
let startupWatch;
function confirmStartup(state){
 if(startupWatch && !state.resolving && state.current?.id===startupWatch.id){
   clearTimeout(startupWatch.timer);
   startupWatch=null;
 }
}
function watchStartup(track,retry){
 if(retry && startupWatch?.id===track.id)return;
 clearTimeout(startupWatch?.timer);
 const watch=startupWatch={id:track.id};
 watch.timer=setTimeout(()=>{
   if(watch!==startupWatch)return;
   startupWatch=null;
   const s=useStore.getState();
   const pending=s.resolving && s.pendingTrackId===watch.id;
   const active=s.current?.id===watch.id && s.playing;
   if(!pending && !active)return;
   playbackEpoch(false,true);
   cancelAudioSelection();
   if(active && s.soundCloudRecording)sendSoundCloudCommand("pause");
   useStore.setState({resolving:false,pendingTrackId:null,toast:"Трек не запустился за минуту",
    ...(active?{playing:false,currentSource:null,soundCloudRecording:null}:{})});
 },60000);
}
`;
const filter="function filterLive(tracks, allowLive) {";
insert(filter,"  tracks = tracks.filter(t=>!blockedRecording(t));");
js=js.replace(filter,()=>helper+filter);
insert("refreshedStartup = false) => {",`    if(blockedRecording(track)){get().showToast("Трек недоступен");return false;}
    watchStartup(track,skipWidget || excluded.length || refreshedStartup);`);
insert("playPlaylist: (playlist, trackId, prefer, shuffle = false) => {",`    playlist={...playlist,tracks:playlist.tracks.filter(t=>!blockedRecording(t))};`);
insert("function openMusicClip(track,direct=false){","  if(blockedRecording(track))return;");
insert("          started = true;","          confirmStartup(state);");
insert("if (!audio || state.soundCloudRecording) return;","    if(!audio.paused && !audio.seeking && audio.currentTime>0)confirmStartup(state);");
fs.writeFileSync(file,js);
