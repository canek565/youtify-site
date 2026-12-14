const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync(process.argv[2],"utf8");
const e=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(process.argv[3])),{catalog:{same_recording:()=>0}}).exports;
assert.equal(typeof e.edition_order,"function");
const scope={TextEncoder,TextDecoder};
for(const name of ["editionEngine","nativeLabel","nativeOrder","nativeRelease","editLabel","audioEdition","allowsEdition","preferOriginal","primaryCredit","sameRelease"]){
 const i=src.indexOf("function "+name+"(");
 assert.ok(i>0,name);
 vm.runInNewContext(src.slice(i,src.indexOf("\n}",i)+2),scope);
}
const tags=["Explicit","dirty","Clean","clean version","без цензуры","С МАТОМ","с цензурой","без мата","radio edit","radio version","official audio","Uncensored","Censored","Live"];
const titles=tags.flatMap(t=>["Песня ("+t+")","Song ["+t+"]","歌 — "+t,"🌕 (feat. Я) ("+t+")","Rock - "+t+" (Live)"]);
const read=()=>titles.map(t=>[scope.editLabel(t),scope.editLabel(t,true)]);
const reference=read();
scope[Symbol.for("youtify.track-engine")]=e;
assert.equal(scope.editionEngine(),e);
assert.deepEqual(read(),reference);
const rows=titles.map(title=>({title}));
for(const track of [{},{title:"Test (Clean)"}]){
 const ordered=scope.nativeOrder(track,rows);
 assert.deepEqual([...ordered],rows.filter(t=>scope.allowsEdition(track,t)).sort((a,b)=>scope.audioEdition(b)-scope.audioEdition(a)));
}
const a={artist:"Dr. Dre",album:"The Chronic",platform:"deezer"};
const b={artist:"Dr. Dre, RBX",artistNames:["Dr. Dre","RBX"],album:a.album,musicVideoType:"MUSIC_VIDEO_TYPE_ATV"};
assert.ok(scope.sameRelease(a,b));
assert.ok(!scope.sameRelease(a,{...b,album:"Other"}));
assert.ok(!scope.sameRelease({...a,artist:"Other"},b));
console.log(titles.length,"edition checks, sorting and credits passed");
