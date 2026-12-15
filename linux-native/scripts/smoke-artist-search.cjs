const fs=require("node:fs"),assert=require("node:assert/strict"),vm=require("node:vm");
const src=fs.readFileSync(process.argv[2],"utf8");
const engine=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(process.argv[3])),{catalog:{same_recording:()=>0}}).exports;
const scope={TextEncoder,api:{dottedArtistKey:s=>s==="K.O.R.N."?"dotted:korn":""},canonicalTitle:t=>t,
  playbackEngine:()=>engine,isRemixOrCover:()=>false,mergeArtistProfiles:rows=>rows,
  sortByNumericRank:(rows,key)=>rows.sort((a,b)=>key(b)-key(a))};
for(const name of ["artistProfileName","artistProfileKey","trackArtistProfileName","profileInput","profileScores","rustSubscription","sameSubscription","meaningfulArtist","artistSearchScore","deriveArtists","selectArtistResults"]){
  const i=src.indexOf("function "+name+"(");
  assert.ok(i>=0,name);
  vm.runInNewContext(src.slice(i,src.indexOf("\n}",i)+2),scope);
}
const names=["Korn","K.O.R.N.","Ozzy Osbourne","Ozzy Osbrone","Ozzy","YouTube Music","Queen Tribute Band","Karaoke","Fan Club","Various Artists","Неизвестный исполнитель","Невідомий виконавець","Грибы","Björk","The Beatles - Topic","NirvanaVEVO","音楽","a".repeat(130)];
const rows=names.map((name,i)=>({id:String(i),name,artist:name,title:names[(i+1)%names.length]}));
for(const q of names){
  scope.playbackEngine=()=>engine;
  const scores=scope.profileScores(rows,q,0);
  assert.deepEqual([...scores],names.map(n=>scope.artistSearchScore(n,q)));
  const native=scope.selectArtistResults(q,rows,rows);
  scope.playbackEngine=()=>({artist_similarity:engine.artist_similarity,artist_name_input:engine.artist_name_input,memory:engine.memory});
  assert.deepEqual(native,scope.selectArtistResults(q,rows,rows));
}
scope.playbackEngine=()=>engine;
const a={id:"UC"+"a".repeat(22),name:"Same"};
for(const [id,expected] of [[a.id,true],["UC"+"b".repeat(22),false],["artist:sc:123",false],["local",true]]){
  assert.equal(scope.rustSubscription(a,{id,name:"Same"}),expected);
}
const big=Array.from({length:5000},(_,i)=>rows[i%rows.length]);
assert.equal(scope.profileScores(big,"Ozzy Osbourne",1).length,5000);
console.log("Artist search, 5000 rows and subscription IDs passed");
