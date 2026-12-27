function exactAudioRow(t){
 if(!t||t.platform!=='youtube'||!/^yt:[\w-]{11}$/.test(t.id)||t.youtubeId&&t.id!=='yt:'+t.youtubeId)return false;
 if(t.musicVideoType && t.musicVideoType!=='MUSIC_VIDEO_TYPE_UGC')return false;
 const name=String(t.originalTitle||t.title||'').trim();
 return !!name && !!t.artist && (!t.durationMs||t.durationMs>60000) &&
 !/\b(?:video|mv|shorts?|teaser|trailer|visuali[sz]er|premiere|vlog|live|concert|preview|interview|out now)\b|клип|видео|концерт|#|@/i.test(name) &&
 !/\/shorts\//i.test(t.externalUrl||'') && !/\s+[-–—]\s+/.test(name);
}
function artistSaved(state,artist){
 const keep=new Map();
 for(const group of [[artist.seedTrack,state.current],state.userData?.likedTracks,state.userData?.recentTracks,...(state.playlists||[]).map(p=>p.tracks)]){
  for(const row of group||[]){
   if(!row?.id||keep.has(row.id)||!trackArtistMatches(row.artist,artist.name))continue;
   if(row.platform==='youtube'&&!songSource(row))continue;
   keep.set(row.id,row);
  }
 }
 return [...keep.values()];
}
async function picker(track){
 const state=get(),lists=state.playlists;
 if(!track||!lists.length)return set({playlistPickerTrack:track});
 try{
  const covers=lists.map(p=>p.cover||'');
  if(covers.some(c=>c&&!/^data:image\/(?:jpeg|png|webp);base64,/i.test(c))||covers.join('').length>4000000)throw Error('cover');
  const i=await window.__TAURI__.core.invoke('show_queue',{
   tracks:lists.map(p=>[String(p.name),[p.tracks.some(r=>r.id===track.id)?'✓':'',String(p.tracks.length),p.description].filter(Boolean).join(' · ')]),
   picker:covers,labels:[tr('Добавить в плейлист')+' · '+track.title,tr('Поиск'),tr('Новый плейлист'),tr('Ничего не найдено')]
  });
  const latest=get();
  if(latest.activeProfileId!==state.activeProfileId)return;
  if(i===lists.length)latest.setPlaylistDialogOpen(true);
  else if(Number.isInteger(i)&&lists[i]&&latest.playlists.some(p=>p.id===lists[i].id))latest.addTrackToPlaylist(lists[i].id,track);
 }catch{if(get().activeProfileId===state.activeProfileId)set({playlistPickerTrack:track})}
}
function patch(bundle,linux=true){
 const fs=require('fs');
 let s=fs.readFileSync(bundle,'utf8');
 function edit(from,to){if(!s.includes(from))throw Error(from);s=s.replace(from,()=>to)}
 edit('function catalogAudio(t){',exactAudioRow+'\n'+artistSaved+'\nfunction catalogAudio(t){\n  if(exactAudioRow(t))return true;');
 edit('function songSource(t){','function songSource(t){\n if(exactAudioRow(t))return true;');
 edit('...youtube.filter(t=>t.musicVideoType==="MUSIC_VIDEO_TYPE_ATV" && trackAlbumName(t))','...youtube.filter(songSource), ...artistSaved(get(),artist)');
 for(const v of ['found','match','fallback'])edit('showArtist('+v+');','showArtist({...'+v+',seedTrack:track});');
 edit('String(value || "").split(/\\s+(?:feat\\.?|ft\\.?)\\s+/i)','String(value || "").split(/,\\s+|\\s+(?:&|feat\\.?|ft\\.?)\\s+/i)');
 if(linux)edit('setPlaylistPickerTrack: (playlistPickerTrack) => set({ playlistPickerTrack }),',picker.toString().replace('async function picker(','setPlaylistPickerTrack: async (').replace('track){','track)=>{')+',');
 fs.writeFileSync(bundle,s);
}
module.exports=patch;
