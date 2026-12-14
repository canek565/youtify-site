const fs=require('fs');
const [bundle,...files]=process.argv.slice(2);
function guests(track){
 const names=new Set();
 for(const title of [track?.title,track?.originalTitle]){
   const credit=String(title||"").match(/(?:^|[\s([])(?:feat(?:uring)?|ft)\.?\s+([^\])]+)/iu);
   if(credit)for(const guest of credit[1].split(/\s+&\s+|,\s*/))names.add(guest.toLowerCase().replace(/[^\p{L}\p{N}]/gu,""));
 }
 return [...names].filter(Boolean);
}
function compatibleGuests(a,b){
 const credited=t=>[...guests(t),t.artist,...(Array.isArray(t.artistNames)?t.artistNames:[])].map(x=>String(x?.name||x||"").toLowerCase().replace(/[^\p{L}\p{N}]/gu,""));
 return guests(a).every(n=>credited(b).includes(n)) && guests(b).every(n=>credited(a).includes(n));
}
const helpers=guests.toString()+"\n"+compatibleGuests.toString()+"\n";
for(const f of files){
 let t=fs.readFileSync(f,"utf8");
 const marker="function matchesPlaybackRecording(expected, candidate, liveFallback) {";
 if(!t.includes(marker))throw Error(f);
 t=t.replace(marker,()=>helpers+marker+"\n  if(!liveFallback && !isLiveTrack(expected) && !compatibleGuests(expected,candidate))return false;");
 fs.writeFileSync(f,t);
}
let t=fs.readFileSync(bundle,"utf8");
const marker='function correctedStudioCandidates(track, candidates) {';
const linux='const tryStream = async (candidate, exact, useAlbumLength = false) => {';
if(!t.includes(marker)||(!t.includes(linux)&&!t.includes('const recording = useAlbumLength ?')))throw Error(bundle);
t=t.replace(linux,linux+'\n    if(!isLiveTrack(track) && !compatibleGuests(track,candidate))throw Error("Different featured artists");');
t=t.replace(marker,()=>helpers+marker).replace('const recording = useAlbumLength ?', 'if(!liveFallback && !isLiveTrack(track) && !compatibleGuests(track,candidate))continue;\n      const recording = useAlbumLength ?').replace('[allowLive, track.id, ...api.recordingIdentity(track)', '["guests-v1",guests(track),allowLive, track.id, ...api.recordingIdentity(track)');
fs.writeFileSync(bundle,t);
