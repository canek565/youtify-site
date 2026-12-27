async function editNativePlaylist(get,set,item){
 if(editNativePlaylist.busy)return;
 const {activeProfileId}=get();
 const valid=()=>get().activeProfileId===activeProfileId && (!item||get().playlists.some(p=>p.id===item.id&&p.name===item.name&&p.cover===item.cover));
 const original=draft=>set({playlistDialogOpen:!item,playlistToEdit:item||null,playlistDraftName:draft});
 editNativePlaylist.busy=true;
 try{
 const cover=item?.cover||"";
 if(cover.length>4000000||cover&&!/^data:image\/(png|jpeg|webp);base64,/.test(cover))return original();
 const result=await window.__TAURI__.core.invoke("playlist_editor",{name:item?.name||"",cover,labels:[
 tr(item?"Редактировать плейлист":"Новый плейлист"),tr(item?"Измени название или обложку.":"Придумай название и добавь обложку."),
 tr(cover?"Изменить обложку":"Загрузить обложку"),tr("Например, Любимое"),tr("Отмена"),tr(item?"Сохранить":"Создать")]});
 if(!valid()||!result)return;
 const [changeCover,name]=result;
 if(changeCover)return original(name);
 if(item)get().updatePlaylist(item.id,{name:name.trim()||item.name,cover:item.cover});
 else get().createPlaylist(name);
 }catch{if(valid())original()}
 finally{editNativePlaylist.busy=false}
}
function patch(f){
 const fs=require('fs');let s=fs.readFileSync(f,'utf8');
 function edit(a,b){if(!s.includes(a))throw Error(a);s=s.replace(a,()=>b)}
 edit('setPlaylistDialogOpen: (playlistDialogOpen) => set({ playlistDialogOpen }),','setPlaylistDialogOpen: open => open?editNativePlaylist(get,set,null):set({playlistDialogOpen:false,playlistDraftName:undefined}),');
 edit('setPlaylistToEdit: (playlistToEdit) => set({ playlistToEdit }),','setPlaylistToEdit: item => item?editNativePlaylist(get,set,item):set({playlistToEdit:null,playlistDraftName:undefined}),');
 edit('function PlaylistDialog() {',editNativePlaylist+'\nfunction PlaylistDialog() {');
 edit('setName(editing?.name || "");','setName(useStore.getState().playlistDraftName ?? editing?.name ?? "");');
 fs.writeFileSync(f,s)
}
module.exports=patch;
