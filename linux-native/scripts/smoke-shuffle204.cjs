const fs=require("node:fs"), assert=require("node:assert/strict");
const file=process.argv[2],src=fs.readFileSync(file,"utf8");
const rank=fs.readFileSync(require("path").join(require("path").dirname(file),"track-ranker.js"),"utf8");
const shuffle=new Function("ranker",rank.slice(rank.indexOf("function shuffleTrackOrder("),rank.indexOf("export function moveTrackOrder("))+src.slice(src.indexOf("function shuffleTracks("),src.indexOf("function collectionOrder("))+";return shuffleCollection")(null);
for(const n of [1,2,21,257]){
 const tracks=Array.from({length:n},(_,id)=>({id}));
 for(let i=0;i<500;i++){
  const id=i%n;
  const result=shuffle(tracks,id);
  assert.equal(result[0].id,id);
  assert.equal(new Set(result).size,n);
  assert.equal(result.length,n);
  assert.equal(tracks[id].id,id);
 }
}
const tracks=Array.from({length:21},(_,id)=>({id}));
const heads=new Set(Array.from({length:1500},()=>shuffle(tracks)[0].id));
assert.equal(heads.size,21);
console.log("Queue anchor, uniqueness, all 21 possible starts and original order OK");
