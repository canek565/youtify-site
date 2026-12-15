
const cache=new Map();
async function albumFromTrack(release,request=fetch){
  const id=/^dz:(\d{1,16})$/.exec(release.seedTrack?.id)?.[1];
  if(!id)return [];
  const read=async route=>{
    const r=await request("https://api.deezer.com/"+route,{signal:AbortSignal.timeout(3500)});
    if(!r.ok)throw Error("Catalog unavailable");
    const data=await r.json();
    if(data.error)throw Error("Catalog error");
    return data;
  };
  const key=s=>String(s||"").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu,"");
  const track=await read("track/"+id);
  const albumId=track.album?.id;
  if(!Number.isSafeInteger(albumId)||key(track.album.title)!==key(release.title))return [];
  const album=await read("album/"+albumId);
  if(album.id!==albumId||key(album.title)!==key(release.title))return [];
  const rows=[...(album.tracks?.data||[])];
  while(rows.length<album.nb_tracks && rows.length<2000){
    const page=await read("album/"+albumId+"/tracks?limit=100&index="+rows.length);
    if(!page.data?.length)return [];
    rows.push(...page.data);
  }
  if(!rows.some(t=>String(t.id)===id)||rows.length<2||rows.some(t=>!t.id||!t.artist?.name||!t.title))return [];
  const result=rows.map(t=>({id:"dz:"+t.id,platform:"deezer",title:t.title,artist:t.artist.name,
    artistNames:[t.artist.name],album:album.title,durationMs:t.duration*1000,artwork:album.cover_medium||album.cover,
    externalUrl:t.link,previewUrl:t.preview,compilation:{id:"dz-album:"+albumId,artist:album.artist?.name,title:album.title}}));
  const credits=t=>[...new Set([t.artist?.name,...(t.contributors||[]).map(c=>c.name)].filter(Boolean))];
  result.find(t=>t.id==="dz:"+id).artistNames=credits(track);
  return result;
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
  if(!rows.length || !/^Various Artists$/i.test(rows[0].compilation.artist))return rows;
  const key=rows[0].compilation.id;
  if(enrichment.has(key))return enrichment.get(key);
  if(enrichment.size>=2||rows.length>36)return rows;
  const work=(async()=>{
    const out=rows.slice();
    let next=0;
    async function worker(){
      while(next<out.length){
        const i=next++,item=out[i];
        if(item.artistNames.length>1||item.creditsChecked)continue;
        try{
          const res=await fetch("https://api.deezer.com/track/"+item.id.slice(3),{signal:AbortSignal.timeout(2400)});
          if(res.status===429)return;
          if(!res.ok)continue;
          const t=await res.json();
          if("dz:"+t.id!==item.id||!t.contributors)continue;
          out[i]={...item,creditsChecked:true,artistNames:[...new Set([item.artist,...t.contributors.map(c=>c.name).filter(Boolean)])]};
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

