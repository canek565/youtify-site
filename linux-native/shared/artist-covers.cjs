(function artistPatch(){
const fs=require('fs'),file=process.argv[2],s=fs.readFileSync(file,'utf8');
function artistRecordings(rows){
  const key=t=>{
    const lead=String(t.artist||'').split(/,\s+|\s+feat\.?\s+/i)[0];
    const title=String(t.title||'').split(/\s+[-–—]\s+/);
    if(title.length>1 && scNorm(title[0])===scNorm(lead))title.shift();
    const name=scNorm(title.join(' '));
    if(!name||!scNorm(lead))return null;
    return JSON.stringify([scNorm(lead),name,isLiveTrack(t)]);
  };
  const album=new Map();
  for(const t of rows){
    const k=key(t);
    if(k && trackAlbumName(t) && t.artwork && !album.has(k))album.set(k,t);
  }
  const result=[],seen=new Map();
  for(let t of rows){
    if((t.platform==='youtube'||t.youtubeId) && !trackAlbumName(t) && t.musicVideoType!=='MUSIC_VIDEO_TYPE_ATV' &&
      !(t.availableOn||[]).some(p=>p!=='youtube')){
      if(/\b(?:out tomorrow|video out now|official teaser|coming soon)\b|#shorts\b|#\w+.*#\w+/i.test(t.title) ||
        (t.durationMs>0 && t.durationMs<=60000 && /#|@|^[a-z'’ ]{16,}$/.test(t.title)))continue;
      const a=album.get(key(t));
      if(a && compatibleGuests(t,a) && (!a.durationMs||!t.durationMs||Math.abs(a.durationMs-t.durationMs)<=12000)){
        t=a.youtubeId||!t.youtubeId?a:{...a,youtubeId:t.youtubeId,youtubeRecording:t,availableOn:[...new Set([...(a.availableOn||[a.platform]),"youtube"])]};
      }
    }
    if(t.id && seen.has(t.id)){const pos=seen.get(t.id);if(!result[pos].youtubeId && t.youtubeId)result[pos]=t;continue;}
    if(t.id)seen.set(t.id,result.length);
    result.push(t);
  }
  return result;
}
const scNorm=s=>s.toLowerCase().replace(/[^a-z]/g,''),isLiveTrack=t=>!!t.live,trackAlbumName=t=>t.album,compatibleGuests=()=>true;
const v={id:'yt',title:'Imagine Dragons - Demons',artist:'ImagineDragons',youtubeId:'123',durationMs:180000},a={id:'dz',title:'Demons',artist:'Imagine Dragons',album:'Night Visions',artwork:'album',durationMs:179000,platform:'deezer'};
const assert=require('assert').strict;
const found=artistRecordings([v,{...v,title:'out tomorrow',id:'ad'},a,{...v,id:'l',live:true},{...v,id:'s',title:'everybody wants to be my enemy',durationMs:15000}]);
assert.deepEqual(found.map(t=>t.id),['dz','l']);assert.equal(found[0].youtubeId,'123');assert.equal(found[0].artwork,'album');assert.equal(artistRecordings([a,v])[0].youtubeId,'123');
const target=': mergeCatalogTracks(found.tracks), releaseTracks: found.releaseTracks';
if(!s.includes(target)||!s.includes('function ArtistView('))throw Error("missing artist view");
fs.writeFileSync(file,s.replace('function ArtistView(',()=>artistRecordings.toString()+'\nfunction ArtistView(').replace(target,': artistRecordings(mergeCatalogTracks(found.tracks)), releaseTracks: found.releaseTracks'))
})()
