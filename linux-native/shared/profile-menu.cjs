async function openProfiles(navigate){
 if(openProfiles.busy)return;
 const state=useStore.getState(),rows=state.profiles,n=rows.length;
 const fallback=()=>useStore.getState().setProfileMenuOpen(true);
 const picker=rows.map(p=>p.photo||"");
 if(!n||picker.some(c=>c&&!/^data:image\/(jpeg|png|webp);base64,/.test(c))||picker.reduce((a,c)=>a+c.length,0)>4000000)return fallback();
 openProfiles.busy=true;
 let index;
 try{
  index=await window.__TAURI__.core.invoke("show_queue",{
   picker,profileActions:[tr("Мой профиль"),tr("Редактировать профиль"),tr("Локальные профили")+" …"],
   current:rows.findIndex(p=>p.id===state.activeProfileId),
   labels:[tr("Локальные профили"),tr("Поиск"),tr("Создать профиль"),tr("Ничего не найдено")],
   tracks:rows.map(p=>[p.name,"♥ "+(p.likedTracks?.length||0)])});
 }catch{fallback();return}finally{openProfiles.busy=false}
 const latest=useStore.getState();
 if(!Number.isInteger(index)||latest.activeProfileId!==state.activeProfileId)return;
 if(index===n)return nativeProfileEditor(true,fallback);
 if(index===n+1)return navigate("profile");
 if(index===n+2)return latest.setProfileEditorOpen(true);
 if(index===n+3)return fallback();
 const chosen=rows[index];
 if(chosen&&chosen.id!==latest.activeProfileId&&latest.profiles.some(p=>p.id===chosen.id))latest.switchProfile(chosen.id)
}
function patch(f){
 const fs=require('fs');let s=fs.readFileSync(f,'utf8');
 const anchor='onClick: () => setProfileMenuOpen(!profileMenuOpen)';
 if(!s.includes(anchor)||!s.includes('function ProfileMenu('))throw Error('profiles');
 fs.writeFileSync(f,s.replace(anchor,'onClick: () => profileMenuOpen?setProfileMenuOpen(false):openProfiles(navigate)').replace('function ProfileMenu(',()=>openProfiles+'\nfunction ProfileMenu('))
}
module.exports=patch;
