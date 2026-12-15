const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync(process.argv[2],"utf8");
const engine=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(process.argv[3])),{catalog:{same_recording:()=>0}}).exports;
let cleanup;
const scope={setTimeout(fn,ms){assert.equal(ms,30000);cleanup=fn;return 1},clearTimeout(){cleanup=null},TextEncoder,playbackEngine:()=>engine,playlistTrackIdentity:t=>t.title+"|"+t.artist,
  searchTrackWords:s=>[s||""],canonicalTitle:s=>s,canonicalArtist:s=>s,trackAlbumName:t=>t.album};
for(const name of ["batchLibrarySearch","nativeTasteHistory","tasteHistory"]){
  const start=src.indexOf("function "+name+"(");
  assert.ok(start>=0);
  vm.runInNewContext(src.slice(start,src.indexOf("\n}",start)+2),scope);
}
const make=i=>({title:"Песня"+i,artist:"作者",id:"id"+i,album:"🎵",artwork:"cover",plays:i+1});
for(let seed=0;seed<100;seed++){
 const saved=Array.from({length:seed},(_,i)=>make(i%17));
 if(saved.length)saved[0].plays=65535;
 const recent=Array.from({length:seed%13},(_,i)=>make((seed+i)%7));
 const state={activeProfileId:"demo",userData:{recentTracks:recent}};
 const played=seed%3?make(seed%23):undefined;
 function run(native){
   let raw=JSON.stringify(saved);
   scope.localStorage={getItem:()=>raw,setItem:(key,value)=>{assert.equal(key,"youtify-taste-v1:demo");raw=value}};
   const history=native?scope.nativeTasteHistory(state,played,"youtify-taste-v1:demo"):scope.tasteHistory(state,played);
   return JSON.stringify([raw,history]);
 }
 scope.playbackEngine=()=>engine;
 const actual=run(true);
 scope.playbackEngine=()=>null;
 assert.equal(actual,run(false));
}
scope.playbackEngine=()=>engine;
const tracks=Array.from({length:4000},(_,i)=>make(i));
const state={userData:{recentTracks:[tracks[0]]},liked:tracks,playlists:[{tracks:[tracks[1],make(5000)]}]};
for(const q of ["Песня5000","作者Песня5000","Песня5000作者","🎵Песня5000","Песня5000🎵"]){
 assert.equal(scope.batchLibrarySearch(state,q)[0].id,"id5000");
}
assert.equal(scope.batchLibrarySearch(state,"Песня0").length,1);
assert.equal(scope.batchLibrarySearch(state,"unknown").length,0);
state.liked=tracks.map(t=>({...t,title:"same"}));
assert.equal(scope.batchLibrarySearch(state,"same").length,32);
state.liked[1].title="updated";
assert.equal(scope.batchLibrarySearch(state,"updated")[0].id,"id1");
cleanup();
assert.equal(scope.batchLibrarySearch.snapshot,null);
assert.equal(scope.batchLibrarySearch(state,"updated")[0].id,"id1");
console.log("100 history comparisons and large library search passed");
