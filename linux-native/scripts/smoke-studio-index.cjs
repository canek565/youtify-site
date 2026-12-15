const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const load=(file,enabled)=>{
 file=path.resolve(file);
 const local=require('node:module').createRequire(file);
 const code=fs.readFileSync(file,"utf8");
 return Function("require","module",code+"\nreturn {publishedRecordings,findPublishedAlternatives,isPublishedStudioRecording,matchesMaskedTitle,compactName,studioIndex:typeof studioIndex==='function'?studioIndex:null}")(enabled?local:()=>null,{});
};
const actual=load(process.argv[2],true),ref=load(process.argv[3]||process.argv[2],false);
assert.ok(actual.studioIndex()?.studio_lookup);
const keys=new Set(["no such song","","the weeknd blinding lights"]);
let verified=0;
for(const entry of ref.publishedRecordings){
 for(const t of entry.titles){
  for(const a of entry.queries){
   keys.add(a+" "+t);keys.add(t+" "+a);
  }
  const meta={title:t,artist:entry.artist,duration:entry.durationMs/1000};
  for(const patch of [{},{duration:meta.duration+3.5},{duration:meta.duration+3.51},{title:"Different"},{title:t+" (Live)"},{artist:"Wrong Artist"}]){
    const info={...meta,...patch};
    assert.equal(actual.isPublishedStudioRecording(entry.youtubeId,info),ref.isPublishedStudioRecording(entry.youtubeId,info),entry.youtubeId);
    verified++;
  }
 }
}
for(const key of keys)assert.deepEqual(actual.findPublishedAlternatives(key),ref.findPublishedAlternatives(key),key);
for(const [plain,masked,want] of [["hello","He**o",true],["hello","H****",false],["f9ck","F**k",false],["привет","Пр•в●т",true],["cafe","Caf*",true],["hello","hello",false],["test","T●st",true]]){
 for(const mod of [actual,ref])assert.equal(mod.matchesMaskedTitle(plain,{title:masked,artist:"Group"}),want,masked);
}
console.log(keys.size,"queries,",verified,"metadata checks,",actual.publishedRecordings.length,"catalog entries");
if(process.argv[3]){
 for(const mod of [ref,actual]){
  const start=performance.now();
  for(let i=0;i<20;i++)for(const k of keys)mod.findPublishedAlternatives(k);
  console.log(keys.size*20,"lookups",(performance.now()-start).toFixed(1),"ms");
 }
}
