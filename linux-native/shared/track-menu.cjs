async function nativeTrackActions(event,track,platforms,sc,play,artist,album){
 event.preventDefault();event.stopPropagation();
 if(nativeTrackActions.busy)return;
 const state=useStore.getState(),actions=[];
 const add=(label,run)=>actions.push({label,run});
 add(tr("Слушать"),()=>play());
 add(tr(favoriteMatch(state.liked,track,track)?"Убрать из любимых":"В любимые"),()=>useStore.getState().toggleLike(track));
 add(tr("Добавить в плейлист"),()=>useStore.getState().setPlaylistPickerTrack(track));
 if(artist&&track.artist)add(track.artist,()=>artist(track));
 if(album&&trackAlbumName(track))add(tr("Открыть альбом")+" · "+trackAlbumName(track),()=>album(track));
 for(const p of new Set(platforms)){
  if(["spotify","youtube","deezer"].includes(p))add(({spotify:"Spotify",youtube:"YouTube Music",deezer:"Deezer"})[p],()=>play(p));
 }
 if(sc||platforms.includes("soundcloud"))add(sc?.preview?tr("SoundCloud · превью"):"SoundCloud",()=>sc?.preview?api.openExternal(sc.url):play("soundcloud"));
 nativeTrackActions.busy=true;
 let slot;
 try{
  slot=await window.__TAURI__.core.invoke("track_actions",{title:String(track.title||""),artist:String(track.artist||""),labels:actions.map(a=>a.label)});
 }catch{
  if(useStore.getState().activeProfileId===state.activeProfileId)state.setSourcePickerTrack(track);
  return
 }finally{nativeTrackActions.busy=false}
 const latest=useStore.getState();
 if(latest.activeProfileId===state.activeProfileId&&Number.isInteger(slot)&&actions[slot])actions[slot].run();
}
function patch(f){
 const fs=require("fs");let s=fs.readFileSync(f,"utf8");
 function edit(a,b){if(!s.includes(a))throw Error(a);s=s.replace(a,()=>b)}
 edit("function TrackCard({",nativeTrackActions+"\nfunction TrackCard({");
 edit("  const playExplicitLive = allowExplicitLive", "  const menuAlbum=reactExports.useContext(TrackAlbumNavigation);\n  const playExplicitLive = allowExplicitLive");
 edit("ref:scNode, className: "+String.fromCharCode(96)+"track-card ","onContextMenu:event=>nativeTrackActions(event,track,availableOn,soundCloudSource,p=>play(track,playExplicitLive&&p!=='spotify'&&p!=='soundcloud'?'live':p),onOpenTrackArtist,menuAlbum),ref:scNode, className: "+String.fromCharCode(96)+"track-card ");
 edit("const setSourcePickerTrack = useStore((state) => state.setSourcePickerTrack);","const menuAlbum=reactExports.useContext(TrackAlbumNavigation);");
 const handler=s.match(/onContextMenu: !playlistRow && availableOn.length > 1 [^]*?\} : undefined,/);
 edit(handler[0],"onContextMenu:event=>nativeTrackActions(event,track,availableOn,soundCloudSource,handlePlay,onOpenTrackArtist,menuAlbum),");
 fs.writeFileSync(f,s)
}
module.exports=patch;
