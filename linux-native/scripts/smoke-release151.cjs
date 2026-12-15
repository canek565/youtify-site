const assert=require("node:assert/strict");
const {albumFromTrack,processRows}=require(require("path").resolve(process.argv[2],"release-cache.cjs"));
(async()=>{
 const artist={name:"A"},track={id:2,title:"Two",artist,album:{id:3,title:"Vol. 2"},contributors:[artist,{name:"B"},{name:"B"}]};
 const a={id:3,title:"Vol. 2",nb_tracks:2,artist,tracks:{data:[{id:1,title:"One",artist,duration:90}]}};
 const request=async url=>({ok:true,json:async()=>url.endsWith("track/2")?track:url.endsWith("album/3")?a:{data:[track]}});
 const release={title:a.title,seedTrack:{id:"dz:2"}};
 const rows=await albumFromTrack(release,request);
 assert.equal(rows.length,2);assert.equal(rows[0].durationMs,90000);
 assert.deepEqual(rows[1].artistNames,["A","B"]);
 assert.deepEqual(await albumFromTrack({...release,title:"Vol. 1"},request),[]);
 assert.equal(processRows(3,{count:2001,size:100}),-1);
 const sc={title:"Example",url:"https://soundcloud.com/artist/example",user:{username:"Artist",verified:true}};
 const out=processRows(2,[sc,{...sc,access:"blocked"},{...sc,user:{}},{...sc,url:"https://soundcloud.com.example/x"}]);
 assert.equal(out.length,1);assert.equal(out[0].verifiedUploader,true);
 console.log("Release and credit checks passed");
})().catch(e=>{console.error(e);process.exitCode=1});
