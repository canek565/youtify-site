const vm=require("node:vm"),fs=require("node:fs"),assert=require("node:assert/strict");
const source=fs.readFileSync(process.argv[2],"utf8");
const api=require(require("node:path").resolve(process.argv[3]));
const test={artist:"Test Artist",title:"Another Song",durationMs:208000,album:"Test Album"};
const candidate={...test,platform:"youtube",title:"Another Song (Clean)",youtubeId:"abcdefghijk",musicVideoType:"MUSIC_VIDEO_TYPE_ATV"};
const requests=[];
const scope={api:{...api,searchSongs:async()=>[{...candidate,youtubeId:"00000000000",artist:"Other Name"},{...candidate,youtubeId:"11111111111",durationMs:30000},candidate],searchStudio:async()=>[]},
  isLiveTrack:api.isLiveTrack,requestPlaybackStream:async(_,id)=>{requests.push(id);return "ok";}};
for(const name of ["primaryCredit","editLabel","audioEdition","cleanAlternative"]){
  const start=source.indexOf("function "+name+"(");
  assert.ok(start>0);
  vm.runInNewContext((name==="cleanAlternative"?"async ":"")+source.slice(start,source.indexOf("\n}",start)+2),scope);
}
(async()=>{
  const result=await scope.cleanAlternative(test,[],{});
  assert.equal(result.youtubeId,candidate.youtubeId);
  assert.deepEqual(requests,[candidate.youtubeId]);
  assert.equal(await scope.cleanAlternative(test,[candidate.youtubeId],{}),null);
  assert.equal(await scope.cleanAlternative(test,[],{cancelled:true}),null);
  const dre={artist:"Dr. Dre",title:"Fuck Wit Dre Day (And Everybody's Celebratin')",durationMs:292000};
  const alternate=await scope.cleanAlternative(dre,[],{});
  const metadata={title:"Dre Day by Dr. Dre ft. Snoop Dogg | Interscope",duration:281};
  assert.ok(api.isPublishedStudioRecording(alternate.youtubeId,metadata,alternate.recording));
  assert.ok(!api.isPublishedStudioRecording(alternate.youtubeId,metadata,dre));
  assert.ok(!api.isPublishedStudioRecording(alternate.youtubeId,{...metadata,duration:30},alternate.recording));
  console.log("Clean fallback checks OK");
})().catch(e=>{console.error(e);process.exitCode=1});
