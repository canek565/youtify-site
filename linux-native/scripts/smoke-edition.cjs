const assert=require("node:assert/strict");
const m=require(require("node:path").resolve(process.argv[2]));
const song={title:"Stan",artist:"Eminem",durationMs:403000};
const match=(a,b)=>m.matchesPlaybackRecording(a,b,false);
for(const label of [" (Explicit)"," [Uncensored]"," - Dirty Version"," (Без цензуры)",""]){
  assert.ok(match(song,{...song,title:"Stan"+label}),label);
}
for(const label of [" (Clean)"," [Censored]"," - Radio Edit"," (Без мата)"]){
  const edit={...song,title:"Stan"+label};
  assert.ok(!match(song,edit),label);
  assert.ok(!match(song,{...song,originalTitle:edit.title}),label);
  assert.ok(match(edit,edit),label);
}
assert.ok(!match(song,{...song,title:"Without Me (Explicit)"}));
console.log("Edition tests passed");
