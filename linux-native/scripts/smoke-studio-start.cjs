const assert=require('node:assert/strict');
const fs=require('node:fs');
const api=require(require('node:path').resolve(process.argv[3]));
const source=fs.readFileSync(process.argv[2],'utf8');
const helpers=source.slice(source.indexOf("function studioQueries("),source.indexOf("function linkedYoutubeCandidate("));
const sample={artist:"Group",title:"Song",durationMs:180000,album:"First"};
const live={...sample,title:"Song (Live at Wembley)",originalTitle:"Song"};
const studio={...sample,platform:"youtube",youtubeId:"12345678901",musicVideoType:"MUSIC_VIDEO_TYPE_ATV"};
for(const x of [live,{...sample,album:"Live at Wembley"},{...sample,originalTitle:"Song (Live)"}]){
 assert.ok(api.isLiveTrack(x));
 assert.ok(!api.matchesPlaybackRecording(sample,x,false));
}
const {studioQueries,studioShortcut}=Function("api","useStore",`
const primaryCredit=t=>t.artistNames[0],trackAlbumName=t=>t.album,normalize=s=>s.toLowerCase();
const isLiveTrack=api.isLiveTrack,usesVideoCut=()=>false,allowsEdition=()=>true,compatibleGuests=()=>true;
${helpers}
return {studioQueries,studioShortcut}`)(api,{getState:()=>({liked:[{...studio,...live},studio]})});
const queries=studioQueries({...sample,artist:"Group, Guest",artistNames:["Group","Guest"]},"Song");
assert.equal(queries.query,"Group Song");
assert.equal(queries.alternate,"Group Song First");
assert.equal(queries.full,"Group, Guest Song");
assert.equal(studioShortcut(sample,[]),studio);
assert.equal(studioShortcut(sample,[studio.youtubeId]),null);
const part=source.slice(source.indexOf("    if(full?.liveFallback && maySwitch"),source.indexOf("    const commit = playbackResultAction(requestId, playbackEpoch(), 0, 0, Boolean(full));"));
assert.ok(part.includes("lookupBackup()"));
const decide=Function("window","lookupBackup","currentRequest","maySwitch",`return (async()=>{
const full={liveFallback:true},track={},isLiveTrack=()=>false,startSoundCloud=url=>url;
${part}
return 'concert'})()`);
(async()=>{
 assert.equal(await decide(globalThis,async()=>"studio",()=>true,true),"studio");
 assert.equal(await decide(globalThis,async()=>null,()=>true,true),"concert");
 assert.equal(await decide(globalThis,async()=>"studio",()=>true,false),"concert");
 let active=true;
 assert.equal(await decide(globalThis,async()=>{active=false;return "studio"},()=>active,true),false);
 console.log("Studio priority, credits, live labels, cancellation and exclusions passed");
})();
