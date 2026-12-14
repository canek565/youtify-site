const fs=require("fs"),[bundle,...files]=process.argv.slice(2);
function pairDecision(left,right,a,b){
 const engine=typeof recordingEngine==="function"?recordingEngine():globalThis[Symbol.for("youtify.track-engine")];
 if(!engine?.match_pair)return null;
 if(!left[0] || !left[1])return false;
 const same=left[0]===right[0];
 const encoder=new TextEncoder();
 const record=(track,id)=>{
   let mask="";
   const raw=track.originalTitle||track.title||"";
   if(!same && /[*•●]/u.test(raw)){
     const words=raw.split(/\s+[-–—]\s+/);
     if(words.length>1 && compatibleCredits(creditKeys(words[0]),trackCredits(track)))words.shift();
     mask=recordingTitle(words.join(" - ")).normalize("NFKD").replace(/(\p{Script=Latin})\p{M}+/gu,"$1")
       .normalize("NFC").toLowerCase().replace(/[•●]/gu,"*").replace(/[^\p{L}\p{N}*]+/gu," ");
   }
   return encoder.encode([id[0],id[1],mask,...trackCredits(track)].join("\0"));
 };
 const x=record(a,left),y=record(b,right);
 const size=x.length+y.length,ptr=engine.recording_pair_buffer(size);
 if(!ptr)return null;
 const view=new Uint8Array(engine.memory.buffer,ptr,size);
 view.set(x);view.set(y,x.length);
 const result=engine.match_pair(x.length,left[2],right[2],isLiveTrack(a)===isLiveTrack(b),b.musicVideoType==="MUSIC_VIDEO_TYPE_ATV");
 return result<0?null:Boolean(result);
}
function sameRelease(a,b){
 const key=s=>String(s||"").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
 return !!key(a.album) && key(a.album)===key(b.album) && !!key(a.artist) && key(a.artist)===key(b.artist);
}
function uniteSearchSources(results,sc){
 const rows=[...results,...sc];
 const groups=groupCatalogRecordings(rows,t=>api.recordingIdentity(t)[0]+"|"+isLiveTrack(t),sameLibraryRecording,false);
 return groups.map(group=>{
   if(group.length===1)return group[0];
   const base=group.find(t=>t.platform!=="soundcloud")||group[0];
   const link=group.filter(t=>t.platform==="soundcloud").map(officialSoundCloudRecording).find(Boolean);
   const sources=new Set(group.flatMap(t=>t.availableOn||[t.platform]));
   return {...base,availableOn:[...sources],soundCloudUrl:link||base.soundCloudUrl};
 });
}
function edit(t,a,b){
 if(!t.includes(a))throw Error(a);
 return t.replace(a,()=>b);
}
for(const file of [...files,bundle]){
 let t=fs.readFileSync(file,"utf8");
 t=edit(t,'function rustGuests(a,b){',sameRelease.toString()+'\nfunction rustGuests(a,b){');
 t=edit(t,'const result=engine.guest_match(left.length);','const result=engine.guest_release_match(left.length,sameRelease(a,b),a.durationMs||0,b.durationMs||0);');
 if(file!==bundle){
   t=edit(t,'function matchesRecording(expected, candidate) {',pairDecision.toString()+'\nfunction matchesRecording(expected, candidate) {');
   const anchor='const [candidateTitle, candidateArtist, candidateDuration] = recordingIdentity(candidate);';
   t=edit(t,anchor,anchor+`
  const verdict=pairDecision([title,artist,duration],[candidateTitle,candidateArtist,candidateDuration],expected,candidate);
  if(verdict!==null)return verdict;`);
   t=edit(t,'album: metadata.album,','album: metadata.album || catalog?.album,');
 }else{
   t=edit(t,'return left.id === right.id || api.matchesRecording(left, right);','return left.id === right.id || (compatibleGuests(left,right) && api.matchesRecording(left, right));');
   t=edit(t,'function mergeLibraryTracks(tracks) {',uniteSearchSources.toString()+'\nfunction mergeLibraryTracks(tracks) {');
   t=edit(t,'[...results,...soundCloudResults]','uniteSearchSources(results,soundCloudResults)');
   t=edit(t,'sourceMode === "soundcloud" ? soundCloudResults :','sourceMode === "soundcloud" ? uniteSearchSources([],soundCloudResults) :');
   t=edit(t,'const linked = officialSoundCloudRecording(track);','const linked = track.soundCloudUrl ? officialSoundCloudRecording({...track,platform:"soundcloud"}) : officialSoundCloudRecording(track);');
   t=edit(t,'const recoverPlayback = (audio) => {','const recoverPlayback = (audio, preview=false) => {');
   t=edit(t,'const refreshRecording = !source.refreshedStartup','const refreshRecording = !preview && !source.refreshedStartup');
   const check='if (!source || audio.getAttribute("src") !== source.url || audio.readyState < 1) return;';
   t=edit(t,check,check+`
          if(playbackEngine()?.preview_clip(useStore.getState().current?.durationMs||0,value*1000)){
            audio.pause();recoverPlayback(audio,true);return;
          }`);
   t=edit(t,'useStore.getState().setDuration(value / 1000);',`if(playbackEngine()?.preview_clip(useStore.getState().current?.durationMs||0,value)){
          reloaded=true;retry();return;
        }
        useStore.getState().setDuration(value / 1000);`);
 }
 fs.writeFileSync(file,t);
}
