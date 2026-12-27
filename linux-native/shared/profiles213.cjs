async function nativeProfileEditor(create,fallback){
 if(nativeProfileEditor.busy)return;
 const state=useStore.getState(),id=state.activeProfileId;
 const profile=state.profiles.find(p=>p.id===id);
 if(!create&&!profile)return fallback();
 const cover=create?"":profile.photo||"";
 const index=create?state.profiles.length%COLORS.length:COLORS.indexOf(profile.color);
 if(index<0||cover.length>4000000||cover&&!/^data:image\/(png|jpeg|webp);base64,/.test(cover))return fallback();
 nativeProfileEditor.busy=true;
 let result;
 try{
  result=await window.__TAURI__.core.invoke("playlist_editor",{name:create?"":profile.name,cover,profile:[index,tr("Цвет аватара")],labels:[
   tr(create?"Создать профиль":"Редактировать профиль"),create?"":tr("Имя, фото и цвет — как в приложении."),create?"":tr("Загрузить фото"),tr("Имя профиля"),tr("Отмена"),tr(create?"Создать":"Сохранить")]});
 }catch{if(useStore.getState().activeProfileId===id)fallback();return}
 finally{nativeProfileEditor.busy=false}
 const latest=useStore.getState();
 if(!result||latest.activeProfileId!==id)return;
 const [photo,input,slot]=result,color=COLORS[slot];
 if(!color||typeof input!=="string")return;
 const name=input.trim();
 if(create){latest.createProfile(name,undefined,color);return}
 const current=latest.profiles.find(p=>p.id===id);
 if(!current||current.name!==profile.name||current.color!==profile.color||current.photo!==profile.photo)return;
 if(photo){useStore.setState({profileEditorOpen:true,avatarDraft:{id,name:input,color}});return}
 latest.updateProfile(id,{name:name||profile.name,color,photo:profile.photo});
}
function patch(f){
 const fs=require('fs');let s=fs.readFileSync(f,'utf8');
 function edit(a,b){if(!s.includes(a))throw Error(a);s=s.replaceAll(a,()=>b)}
 edit("function ProfileEditor({ profile, onClose }) {",nativeProfileEditor+'\nfunction ProfileEditor({ profile, onClose }) {\n  const pending=useStore.getState().avatarDraft;const draft=pending?.id===profile.id?pending:profile;');
 edit('reactExports.useState(profile.name);','reactExports.useState(draft.name);');
 edit('reactExports.useState(profile.color);','reactExports.useState(draft.color);');
 edit('setProfileEditorOpen: (profileEditorOpen) => set({ profileEditorOpen }),','setProfileEditorOpen: open => open?nativeProfileEditor(false,()=>set({profileEditorOpen:true,avatarDraft:null})):set({profileEditorOpen:false,avatarDraft:null}),');
 edit('onClick: () => setCreating(true)','onClick: () => nativeProfileEditor(true,()=>setCreating(true))');
 edit('createProfile: (name, photo) =>','createProfile: (name, photo, chosenColor) =>');
 edit('color: colors[state.profiles.length % colors.length],','color: colors.includes(chosenColor)?chosenColor:colors[state.profiles.length % colors.length],');
 fs.writeFileSync(f,s)
}
module.exports=patch;
