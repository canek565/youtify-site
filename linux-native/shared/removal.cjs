async function confirmRemoval(get,set,value,profile){
 const key=profile?"profileToDelete":"playlistToDelete";
 if(!value)return set({[key]:null});
 const state=get();
 const item=profile?state.profiles.find(p=>p.id===value):state.playlists.find(p=>p.id===value.id);
 if(!item||confirmRemoval.busy)return;
 const current=()=>get().activeProfileId===state.activeProfileId &&
   (profile?get().profiles:get().playlists).some(p=>p===item) &&
   (!profile||get().profiles.length===state.profiles.length);
 confirmRemoval.busy=true;
 try{
  const labels=[
   tr(profile?"Удалить профиль?":"Удалить плейлист?"),
   tr(profile?"«{0}» будет удалён с этого компьютера.":"«{0}» будет удалён. Это действие нельзя отменить.",item.name),
   profile?tr("{0} любимых · {1} прослушано",item.likedTracks.length,listeningTotal(item.id,item.recentTracks)):tr("{0} трек в плейлисте|{0} трека в плейлисте|{0} треков в плейлисте",item.tracks.length),
   profile&&state.profiles.length===1?tr("Это последний профиль — после удаления откроется создание нового, как при первом запуске."):"",
   tr("Отмена"),tr("Удалить")
  ];
  const ok=await window.__TAURI__.core.invoke("confirm_removal",{labels});
  if(ok===true&&current())return profile?get().deleteProfile(item.id):get().deletePlaylist(item.id);
 }catch{if(current())set({[key]:value})}
 finally{confirmRemoval.busy=false}
}
function patch(f){
 const fs=require('fs');let s=fs.readFileSync(f,'utf8');
 for(const [name,key] of [['Profile','profile'],['Playlist','playlist']]){
 const anchor='set'+name+'ToDelete: ('+key+'ToDelete) => set({ '+key+'ToDelete }),';
 if(!s.includes(anchor))throw Error(anchor);
 s=s.replace(anchor,'set'+name+'ToDelete: value => confirmRemoval(get,set,value,'+(key==='profile')+'),')
 }
 fs.writeFileSync(f,s.replace('function DeletePlaylistDialog()',()=>confirmRemoval+'\nfunction DeletePlaylistDialog()'));
}
module.exports=patch;
