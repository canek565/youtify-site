const fs=require("fs");
function mergedProfile(backup,current,profiles,local){
 if(!current||current.id!==backup.profile.id||current.name!==backup.profile.name&&current.id==="profile-main")return null;
 function union(old=[],added=[],playlist=false){
  const out=old.slice(),positions=new Map(out.map((item,i)=>[item.id,i]));
  for(const item of added){
   if(!positions.has(item.id)){positions.set(item.id,out.length);out.push(item)}
   else if(playlist){const i=positions.get(item.id);out[i]={...out[i],tracks:union(out[i].tracks,item.tracks)}}
  }
  return out
 }
 const profile={...current};
 for(const key of ["likedTracks","recentTracks","subscribedArtists"])profile[key]=union(current[key],backup.profile[key]);
 return {profile,profiles:profiles.map(p=>p.id===profile.id?profile:p),playlists:union(local,backup.playlists,true)}
}
function patch(file){
 let s=fs.readFileSync(file,"utf8");
 if(s.includes("function mergedProfile("))return;
 const edit=(a,b)=>{if(!s.includes(a))throw Error(a);s=s.replace(a,()=>b)};
 edit('const restore = async () => {\n    setError("");',mergedProfile+'\n  const restore = async (update) => {\n    setError("");');
 edit('const { profile, profiles, playlists } = restoreProfileBackup(backup, existingProfiles, loadPlaylists);',
 'const result=update===true?mergedProfile(backup,existingProfiles.find(p=>p.id===state.activeProfileId),existingProfiles,state.playlists):restoreProfileBackup(backup,existingProfiles,loadPlaylists);\n      if(!result){setError(tr("Выберите файл текущего профиля"));return}\n      const {profile, profiles, playlists}=result;');
 const button='jsxRuntimeExports.jsx("button",{type:"button",className:"secondary-button",disabled:busy,onClick:()=>restore(true),children:tr("Обновить профиль")})';
 edit('          importButton\n','          importButton,'+button+'\n');
 edit('tr("Импорт профиля")] }),','tr("Импорт профиля")] }),'+button.replace("secondary-button","profile-open-button")+',');
 edit('  "Импорт профиля":', '  "Обновить профиль": {en:"Update profile",uk:"Оновити профіль",de:"Profil aktualisieren",fr:"Mettre à jour le profil",it:"Aggiorna profilo",pl:"Aktualizuj profil",es:"Actualizar perfil"},\n  "Выберите файл текущего профиля": {en:"Choose the current profile backup",uk:"Виберіть файл поточного профілю"},\n  "Импорт профиля":');
 fs.writeFileSync(file,s)
}
module.exports=patch;
module.exports.merge=mergedProfile;
