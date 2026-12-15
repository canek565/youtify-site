
const cache=new Map();
async function albumFromTrack(release,request=fetch){
  const id=/^dz:(\d{1,16})$/.exec(release.seedTrack?.id)?.[1];
  const route=processRows(7,{seed:id});if(!route)return [];
  const read=async route=>{
    const r=await request("https://api.deezer.com/"+route,{signal:AbortSignal.timeout(3500)});
    if(!r.ok)throw Error("Catalog unavailable");
    const data=await r.json();
    if(data.error)throw Error("Catalog error");
    return data;
  };
  const key=s=>String(s||"").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu,"");
  const track=await read(route);
  const query={seed:id,title:key(release.title),track:{id:track.id,album:{id:track.album?.id}},trackTitle:key(track.album?.title)};
  const albumRoute=processRows(7,query);
  if(!albumRoute)return [];
  const album=await read(albumRoute);
  const albumId=processRows(7,{...query,album:{id:album.id},albumTitle:key(album.title)});
  if(!albumId)return [];
  const rows=[...(album.tracks?.data||[])];
  while(true){
    const next=processRows(3,{count:Number(album.nb_tracks)||0,size:rows.length});
    if(next===null)break;
    if(next<0)return [];
    const page=await read("album/"+albumId+"/tracks?limit=100&index="+next);
    if(!page.data?.length)return [];
    rows.push(...page.data);
  }
  return processRows(0,{album,track,rows});
}
function cachedRelease(release,load){
  const key=JSON.stringify([release.id,release.title,release.seedTrack?.id]);
  const hit=cache.get(key);
  if(hit&&hit.until>Date.now())return hit.promise;
  const promise=Promise.resolve().then(load);
  const entry={promise,until:Date.now()+300000};
  cache.set(key,entry);
  if(cache.size>10)cache.delete(cache.keys().next().value);
  const drop=()=>{if(cache.get(key)===entry)cache.delete(key)};
  promise.then(rows=>{if(!rows?.length||rows.length>120)drop()},drop);
  return promise;
}
module.exports={albumFromTrack,cachedRelease};

const enrichment=new Map();
module.exports.credits=async function(release){
  const rows=await cachedRelease({...release,id:"from-track"},()=>albumFromTrack(release));
  const plan=processRows(8,rows);
  if(!plan?.jobs.length)return rows;
  const {key,jobs}=plan;
  if(enrichment.has(key))return enrichment.get(key);
  if(enrichment.size>=2)return rows;
  const work=(async()=>{
    const out=rows.slice();
    let next=0;
    async function worker(){
      while(next<jobs.length){
        const {index:i,route}=jobs[next++],item=out[i];
        
        try{
          const res=await fetch("https://api.deezer.com/"+route,{signal:AbortSignal.timeout(2400)});
          if(res.status===429)return;
          if(!res.ok)continue;
          const t=await res.json();
          if("dz:"+t.id!==item.id||!t.contributors)continue;
          out[i]={...item,creditsChecked:true,artistNames:processRows(1,{name:item.artist,track:t})};
        }catch{}
      }
    }
    await Promise.all([worker(),worker()]);
    rows.splice(0,rows.length,...out);
    return out;
  })();
  enrichment.set(key,work);
  try{return await work}finally{enrichment.delete(key)}
};


let engine;
function processRows(op,input){
  if(!engine)engine=new WebAssembly.Instance(new WebAssembly.Module(
    require("node:fs").readFileSync(require("node:path").join(__dirname,"catalog-backend.wasm")))).exports;
  const bytes=Buffer.from(JSON.stringify(input));
  const ptr=engine.reserve(bytes.length);
  if(!ptr)throw Error("Catalog too large");
  new Uint8Array(engine.memory.buffer,ptr,bytes.length).set(bytes);
  const len=engine.release_data(op);
  if(!len)throw Error("Invalid catalog response");
  return JSON.parse(Buffer.from(engine.memory.buffer,engine.output(),len).toString("utf8"));
}
module.exports.processRows=processRows;