
const fs=require('fs'),file=process.argv[2];
let s=fs.readFileSync(file,'utf8');
function patch(a,b,n=1){if(s.split(a).length!==n+1)throw Error(a);s=s.split(a).join(b)}
function logic(){
const scCache=new Map(),scJobs=new Map();
let scRunning=0;
const scNorm=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const scArtists=t=>String(t.artist||'').split(/,\s+|\s+feat\.?\s+/i).map(scNorm).filter(Boolean);
const scKey=t=>JSON.stringify([scArtists(t),scNorm(t.title),isLiveTrack(t),t.durationMs||0,scNorm(t.originalTitle)]);
function sameScEdition(a,b){
 const aa=scArtists(a),bb=scArtists(b);
 if(!aa.length||aa[0]!==bb[0]||!a.title||scNorm(a.title)!==scNorm(b.title))return false;
 if(aa.length>1&&bb.length>1&&aa.join('|')!==bb.join('|'))return false;
 if(isLiveTrack(a)!==isLiveTrack(b)||!compatibleGuests(a,b))return false;
 const edits=t=>(String(t.originalTitle||t.title).toLowerCase().match(/\b(?:remix|mix|refix|cover|instrumental|live|acoustic|slowed|sped|extended|edit|karaoke|demo|remaster(?:ed)?|clean|radio)\b|ремикс|кавер|концерт/gu)||[]).join('|');
 return edits(a)===edits(b)&&(!a.durationMs||!b.durationMs||Math.abs(a.durationMs-b.durationMs)<=6000);
}
function cachedSc(t){
 const row=scCache.get(scKey(t));
 return row&&row.until>Date.now()?row:null;
}
async function discoverSc(track){
 const slug=v=>v.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
 const artist=slug(track.artist.split(/,\s+/)[0]),title=slug(track.title);
 const find=rows=>rows.find(c=>officialSoundCloudRecording(c)&&sameScEdition(track,c));
 if(artist&&title){
   const url='https://soundcloud.com/'+artist+'/'+title;
   const hit=find(await api.searchSongs(url,'soundcloud').catch(()=>[]));
   if(hit&&officialSoundCloudRecording(hit)===url)return url;
 }
 const hit=find(await api.searchSongs(track.artist+' '+track.title,'soundcloud').catch(()=>[]));
 return hit?officialSoundCloudRecording(hit):null;
}
function pumpSc(){
 if(document.hidden)return;
 for(const [key,job] of scJobs){
  if(scRunning>=2)break;
  if(job.running||!job.listeners.size)continue;
  job.running=true;scRunning++;
  discoverSc(job.track).catch(()=>null).then(url=>{
   if(scCache.size>=512)scCache.delete(scCache.keys().next().value);
   scCache.set(key,{url,until:Date.now()+(url?3600000:180000)});
   scJobs.delete(key);scRunning--;
   if(url)job.listeners.forEach(refresh=>refresh());
   pumpSc();
  });
 }
}
document.addEventListener('visibilitychange',pumpSc);
function useScSource(track,ref){
 const source=soundCloudSourceForTrack(track);
 const key=!source&&track.artist&&track.title&&track.platform!=='soundcloud'?scKey(track):'';
 const [,refresh]=reactExports.useReducer(x=>x+1,0);
 reactExports.useEffect(()=>{
  if(!key||!ref.current||cachedSc(track)||typeof IntersectionObserver==='undefined')return;
  let timer,job;
  const cancel=()=>{
   clearTimeout(timer);job?.listeners.delete(refresh);
   if(job&&!job.running&&!job.listeners.size&&scJobs.get(key)===job)scJobs.delete(key);
  };
  const observer=new IntersectionObserver(([entry])=>{
   cancel();
   if(entry.isIntersecting)timer=setTimeout(()=>{
    if(cachedSc(track))return refresh();
    job=scJobs.get(key)||{track,listeners:new Set()};
    job.listeners.add(refresh);scJobs.set(key,job);pumpSc();
   },350);
  });
  observer.observe(ref.current);
  return ()=>{observer.disconnect();cancel()};
 },[key]);
 return source;
}
}
function merge(){
 const rows=[...results],byTitle=new Map();
 results.forEach((t,i)=>{
 const key=scNorm(t.title);
 if(!byTitle.has(key))byTitle.set(key,[]);
 byTitle.get(key).push(i);
 });
 for(const t of sc){
 const i=byTitle.get(scNorm(t.title))?.find(i=>sameScEdition(rows[i],t));
 const link=officialSoundCloudRecording(t);
 if(i!==undefined&&link){
 const m=rows[i];
 rows[i]={...m,availableOn:[...new Set([...(m.availableOn||[m.platform]),'soundcloud'])],soundCloudUrl:m.soundCloudUrl||link};
 }else rows.push(t);
 }
}
const body=f=>f.toString().slice(f.toString().indexOf('{')+1,-1);
patch('function uniteSearchSources(results,sc){',body(logic)+'\nfunction uniteSearchSources(results,sc){');
patch('const rows=[...results,...sc];',body(merge));
patch('function soundCloudSourceForTrack(track) {','function soundCloudSourceForTrack(track) {\n  const discovered=!track.soundCloudUrl && track.platform!=="soundcloud" && cachedSc(track)?.url;\n  if(discovered)return {url:discovered,preview:false};');
patch('const soundCloudSource = soundCloudSourceForTrack(track);','const scNode=reactExports.useRef(null);\n  const soundCloudSource = useScSource(track,scNode);',2);
patch('className: `track-card ${isCurrent','ref:scNode, className: `track-card ${isCurrent');
patch('ref: sourceRef, className:', 'ref:reactExports.useCallback(node=>{sourceRef.current=node;scNode.current=node},[sourceRef]), className:');
fs.writeFileSync(file,s);

