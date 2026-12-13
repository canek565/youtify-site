const sourceMessages = {
  ru:["Сменить источник","Только отрывок","Полная запись недоступна. Источник не изменён."],
  uk:["Змінити джерело","Лише уривок","Повний запис недоступний. Джерело не змінено."],
  en:["Switch source","Preview only","Full recording unavailable. Source unchanged."],
  de:["Quelle wechseln","Nur Vorschau","Vollständige Aufnahme nicht verfügbar. Quelle unverändert."],
  pl:["Zmień źródło","Tylko fragment","Pełne nagranie niedostępne. Źródło bez zmian."],
  es:["Cambiar fuente","Solo fragmento","Grabación completa no disponible. Se mantiene la fuente."]
};
function playingService(s) {
  return s.soundCloudRecording ? "soundcloud" : s.currentSource?.platform || (s.currentSource?.url ? "youtube" : "auto");
}
async function changePlayingService(destination) {
  const initial=useStore.getState();
  const track=initial.current;
  const msg=sourceMessages[initial.language] || sourceMessages.en;
  if(!track || initial.resolving) return;
  const epoch=playbackEpoch();
  const active=playingService(initial);
  await loadTrackRanker().catch(()=>{});
  const engine=playbackEngine();
  if(!engine?.begin_source_switch) return initial.showToast(msg[2]);
  const token=engine.begin_source_switch();
  const route=engine.source_destination(PREFERENCE_ORDER.indexOf(active),PREFERENCE_ORDER.indexOf(destination),false);
  if(!route || epoch!==playbackEpoch()) return;
  let timer,source;
  try {
    const linked=route===3 ? soundCloudSourceForTrack(track) : null;
    const task=route===3 ? (linked && !linked.preview ? linked.url : findOfficialSoundCloudAlternate(track)) : resolveYoutube(track);
    source=await Promise.race([task,new Promise(r=>{timer=setTimeout(()=>r(null),12000)})]);
  }catch{}finally{clearTimeout(timer);}
  const state=useStore.getState();
  const same=state.current===track && epoch===playbackEpoch() && !state.resolving && state.soundCloudRecording===initial.soundCloudRecording && state.currentSource===initial.currentSource;
  const ready=route===3 ? typeof source==="string" && !!source : !!source?.url && !source.isPreview;
  const audio=document.querySelector("audio[data-active]");
  const position=active==="youtube" && audio?.readyState ? audio.currentTime : state.progress;
  const resumeAt=engine.source_resume(token,same,ready,position,state.duration);
  if(resumeAt===-2) return;
  if(resumeAt<0) return state.showToast(msg[2]);
  const requestId=playbackEpoch(false,true);
  cancelAudioSelection();
  if(active==="soundcloud") sendSoundCloudCommand("pause");
  useStore.setState({
    currentSource:route===1 ? {...source,platform:"youtube",requestId,trackKey:cacheKey(track,false),requestedAt:performance.now(),excluded:[],resumeAt} : null,
    soundCloudRecording:route===3 ? source : null,
    progress:resumeAt,preservePosition:false,playing:state.playing,resolving:false,pendingTrackId:null
  });
}
function SourceControl(){
  const active=useStore(playingService);
  const language=useStore(s=>s.language);
  const busy=useStore(s=>s.resolving);
  const available=useStore(s=>!!s.current);
  const msg=sourceMessages[language] || sourceMessages.en;
  const [pending,setPending]=reactExports.useState(false);
  return jsxRuntimeExports.jsxs("label",{className:"preference-button "+active,style:{position:"relative",cursor:"pointer"},title:msg[0],children:[
    jsxRuntimeExports.jsx(active==="youtube"?Youtube:active==="auto"?Sparkles:Music2,{size:15}),
    jsxRuntimeExports.jsx("span",{children:pending?"…":tr(PREFERENCE_LABEL[active])}),
    jsxRuntimeExports.jsx("select",{"aria-label":msg[0],value:active,disabled:!available||busy||pending,
      style:{position:"absolute",inset:0,width:"100%",height:"100%",opacity:0,cursor:"pointer"},
      onChange:async e=>{const dest=e.target.value;setPending(true);try{await changePlayingService(dest);}finally{setPending(false);}},
      children:PREFERENCE_ORDER.map(name=>jsxRuntimeExports.jsx("option",{value:name,disabled:name==="deezer"||name==="auto",hidden:name==="auto",children:name==="deezer"?"Deezer · "+msg[1]:tr(PREFERENCE_LABEL[name])},name))
    })
  ]});
}
function tasteHistory(state,played) {
  const key="youtify-taste-v1:"+state.activeProfileId;
  const items=new Map();
  try {
    const rows=JSON.parse(localStorage.getItem(key)||"[]");
    for(const row of rows) if(row?.title && row.artist) items.set(playlistTrackIdentity(row),row);
  }catch{}
  const recent=state.userData.recentTracks || [];
  function record(t,increment) {
    if(!t?.artist||!t.title)return;
    const id=playlistTrackIdentity(t);
    const old=items.get(id);
    if(old&&!increment)return;
    items.set(id,{id:t.id,title:t.title,artist:t.artist,album:t.album,platform:t.platform,durationMs:t.durationMs,youtubeId:t.youtubeId,
      mixGenre:t.mixGenre,plays:Math.min(65535,(Number(old?.plays)||0)+1)});
  }
  for(const track of recent)record(track,false);
  if(played)record(played,true);
  try{localStorage.setItem(key,JSON.stringify([...items.values()]));}catch{}
  const rest=new Map(items);
  const history=recent.map(track=>{
    const id=playlistTrackIdentity(track);
    rest.delete(id);
    return {...track,plays:items.get(id)?.plays||1};
  });
  return history.concat([...rest.values()]);
}
