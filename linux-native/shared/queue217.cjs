async function showNativeQueue(artist,album){
 const state=useStore.getState();
 const rows=filterLive(playbackQueue(state),state.config.allowLiveVersions);
 const current=rows.findIndex(t=>t.id===state.current?.id);
 try{
  const index=await window.__TAURI__.core.invoke("show_queue",{
    trackActions:true,details:rows.map(t=>[String(t.album||""),Number.isSafeInteger(t.durationMs)&&t.durationMs>0?t.durationMs:0]),tracks:rows.map(t=>[String(t.title||""),String(t.artist||"")]),current:current<0?null:current,
    labels:[tr("Очередь"),tr("Поиск"),tr("Сейчас играет"),tr("Ничего не найдено")]
  });
  const latest=useStore.getState();
  if(!Number.isInteger(index)||latest.playlistId!==state.playlistId||latest.activeProfileId!==state.activeProfileId)return;
  const menu=index>=rows.length;
  const track=rows[menu?index-rows.length:index];
  if(!track)return;
  const play=prefer=>{
   const s=useStore.getState();
   if(s.activeProfileId!==state.activeProfileId||s.playlistId!==state.playlistId)return;
   const chosen=filterLive(playbackQueue(s),s.config.allowLiveVersions).find(t=>t.id===track.id);
   if(chosen)void s.play(chosen,prefer,true);
  };
  if(menu)openRowActions(track,play,artist,album);
  else play();
 }catch{useStore.getState().showToast(tr("Не удалось открыть очередь"))}
}
function openRowActions(track,play,artist,album){
 const platforms=new Set(track.availableOn??[track.platform]);
 if(track.youtubeId)platforms.add("youtube");
 return nativeTrackActions(null,track,[...platforms],soundCloudSourceForTrack(track),play,artist,album)
}
function patch(f){
 const fs=require('fs');let s=fs.readFileSync(f,'utf8');
 function edit(a,b){if(!s.includes(a))throw Error(a);s=s.replace(a,()=>b)}
 const player='function Player({ audioRef, onTogglePlay, onArtistClick }) {';
 const start=s.indexOf("async function showNativeQueue()");
 if(start>=0)s=s.slice(0,start)+s.slice(s.indexOf(player,start));
 else edit('className: "icon-button", title: tr("Очередь")','className: "icon-button", onClick: showNativeQueue, title: tr("Очередь")');
 edit(player,showNativeQueue+'\n'+openRowActions+'\n'+player+'\n const queueAlbum=reactExports.useContext(TrackAlbumNavigation);');
 edit('onClick: showNativeQueue,','onClick: ()=>showNativeQueue(onArtistClick,queueAlbum),');
 edit('event.preventDefault();event.stopPropagation();\n if(nativeTrackActions.busy)','event?.preventDefault();event?.stopPropagation();\n if(nativeTrackActions.busy)');
 edit('function useCollectionFinder(key,rows,play){','function useCollectionFinder(key,rows,play,artist){\n const album=reactExports.useContext(TrackAlbumNavigation);');
 edit('ref.current={key,rows,play};','ref.current={key,rows,play,artist,album};');
 edit('sortLabels:[tr("По умолчанию")','trackActions:true,sortLabels:[tr("По умолчанию")');
 edit('const id=snapshot.rows[index]?.id;\n    if(id&&latest.rows.some(t=>t.id===id))latest.play(id);',"const menu=index>=snapshot.rows.length;\n    const id=snapshot.rows[menu?index-snapshot.rows.length:index]?.id;\n    const track=id&&latest.rows.find(t=>t.id===id);\n    if(!track)return;\n    if(!menu)return latest.play(id);\n    openRowActions(track,prefer=>{\n     if(alive&&ref.current.key===snapshot.key&&state.activeProfileId===useStore.getState().activeProfileId&&ref.current.rows.some(t=>t.id===id))ref.current.play(id,prefer)\n    },latest.artist,latest.album);");
 edit('useCollectionFinder(LIKED_PLAYLIST_ID,liked,playLiked);','useCollectionFinder(LIKED_PLAYLIST_ID,liked,playLiked,onOpenTrackArtist);');
 edit('useCollectionFinder(collection.id,ordered,playArtistTrack);','useCollectionFinder(collection.id,ordered,playArtistTrack,onOpenTrackArtist);');
 edit('useCollectionFinder(playlist.id,tracks,id=>playPlaylist(playlist,id));','useCollectionFinder(playlist.id,tracks,(id,p)=>playPlaylist(playlist,id,p),onOpenTrackArtist);');
 fs.writeFileSync(f,s)
}
module.exports=patch;
