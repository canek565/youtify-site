function useCollectionFinder(key,rows,play){
 const ref=reactExports.useRef(null);
 ref.current={key,rows,play};
 reactExports.useEffect(()=>{
  let alive=true;
  async function find(event){
   if(!event.ctrlKey||event.altKey||event.shiftKey||event.code!=="KeyF"||event.defaultPrevented||event.target?.closest?.("input,textarea,[contenteditable=true]")||document.querySelector(".modal-backdrop"))return;
   const snapshot=ref.current;
   if(!snapshot.rows.length||useCollectionFinder.busy)return;
   event.preventDefault();
   const state=useStore.getState();
   useCollectionFinder.busy=true;
   try{
    const current=snapshot.rows.findIndex(t=>state.current&&sameLibraryRecording(t,state.current));
    const index=await window.__TAURI__.core.invoke("show_queue",{
     tracks:snapshot.rows.map(t=>[String(t.title||""),String(t.artist||"")]),
     details:snapshot.rows.map(t=>[String(trackAlbumName(t)||""),Number.isSafeInteger(t.durationMs)&&t.durationMs>0?t.durationMs:0]),
     current:current<0?null:current,
     labels:[tr("Поиск")+" · "+tr("Треки"),tr("Поиск"),tr("Сейчас играет"),tr("Ничего не найдено")],
     sortLabels:[tr("По умолчанию"),tr("По названию"),tr("ИСПОЛНИТЕЛЬ"),tr("По альбому"),tr("ВРЕМЯ")]
    });
    const latest=ref.current;
    if(!alive||latest.key!==snapshot.key||state.activeProfileId!==useStore.getState().activeProfileId||!Number.isInteger(index))return;
    const id=snapshot.rows[index]?.id;
    if(id&&latest.rows.some(t=>t.id===id))latest.play(id);
   }catch{if(alive)useStore.getState().showToast(tr("Не удалось открыть очередь"))}
   finally{useCollectionFinder.busy=false}
  }
  window.addEventListener("keydown",find);
  return ()=>{alive=false;window.removeEventListener("keydown",find)};
 },[]);
}
function patch(f){
 const fs=require('fs');let s=fs.readFileSync(f,'utf8');
 function edit(a,b){if(!s.includes(a))throw Error(a);s=s.replace(a,()=>a+'\n'+b)}
 s=useCollectionFinder.toString()+'\n'+s;
 edit('const { ordered: liked } = useCollectionShuffle(LIKED_PLAYLIST_ID, filterLive(likedAll, allowLive));','  useCollectionFinder(LIKED_PLAYLIST_ID,liked,playLiked);');
 edit('const playArtistTrack = (trackId, prefer) => playPlaylist(collection, trackId, prefer);','  useCollectionFinder(collection.id,ordered,playArtistTrack);');
 edit('const { ordered: tracks, shuffled } = useCollectionShuffle(playlist.id, visibleList(playlist.tracks, allowLive));','  useCollectionFinder(playlist.id,tracks,id=>playPlaylist(playlist,id));');
 fs.writeFileSync(f,s)
}
module.exports=patch;
