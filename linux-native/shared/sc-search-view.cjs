(function patch(){
const fs=require('fs'),f=process.argv[2];let s=fs.readFileSync(f,'utf8')
function scSearchView(primary,extra,query){
  const profiles=new Map(),seen=new Set(),original=[],mix=[];
  const remix=/(?:\b(?:remix(?:es)?|bootleg|mashup|rework|flip|refix|vip edit)\b|ремикс)/iu;
  for(const t of [...primary,...extra]){
    const link=t.soundCloudUrl||t.externalUrl;
    const account=/^https:\/\/soundcloud\.com\/([a-z0-9_-]+)\/[^/?#]+\/?(?:[?#].*)?$/i.exec(link)?.[1];
    if(!account||seen.has(t.id||link))continue;
    seen.add(t.id||link);
    const name=t.artist||account;
    if(!profiles.has(account))profiles.set(account,{id:'artist:sc:'+account,name,source:'soundcloud',soundCloudAccount:account,externalUrl:'https://soundcloud.com/'+account,artwork:t.artistArtwork||'',seedTrack:t});
    (remix.test(t.title)?mix:original).push(t);
  }
  const key=scNorm(query);
  const rank=p=>[p.name,p.soundCloudAccount].reduce((v,n)=>Math.max(v,scNorm(n)===key?4:key&&scNorm(n).includes(key)?3:key.includes(scNorm(n))?2:0),0)+Number(!!p.seedTrack.verifiedUploader)*0.5;
  const artists=[...profiles.values()].sort((a,b)=>rank(b)-rank(a)).slice(0,6);
  const [first,second]=remix.test(query)?[mix,original]:[original,mix];
  return {artists,tracks:[...first.slice(0,3),...second.slice(0,3),...first.slice(3),...second.slice(3)]};
}
function useScSearch(mode,q,tracks){
  const [extra,setExtra]=reactExports.useState(null);
  reactExports.useEffect(()=>{
    if(mode!=="soundcloud"||!q||/soundcloud\.com\/|snd\.sc\/|https?:/i.test(q))return;
    const base=q.replace(/\bremix(?:es)?\b|ремикс(?:ы)?/giu," ").trim();
    const other=base===q.trim()?q+" remix":base;
    if(!other||other.length>300)return;
    let active=true;
    const timer=setTimeout(()=>{api.searchSongs(other,"soundcloud").then(rows=>{
      if(active&&Array.isArray(rows))setExtra({q,rows});
    }).catch(()=>{});},180);
    return ()=>{active=false;clearTimeout(timer)};
  },[mode,q]);
  return reactExports.useMemo(()=>mode==="soundcloud"?scSearchView(tracks,extra?.q===q?extra.rows:[],q):null,[mode,q,tracks,extra]);
}
const scNorm=s=>s.toLowerCase().replace(/\s/g,'');
const a={artist:'Band',title:'Tune',id:'a',externalUrl:'https://soundcloud.com/band/tune'},b={artist:'DJ',title:'Tune (DJ Remix)',id:'b',externalUrl:'https://soundcloud.com/dj/tune'};
const check=require('assert').strict;
check.deepEqual(scSearchView([a],[a,b],'Tune').tracks,[a,b]);
check.deepEqual(scSearchView([a],[b],'Tune remix').tracks,[b,a]);
check.equal(scSearchView([b,a],[],'band').artists[0].soundCloudAccount,'band');
function edit(from,to){if(!s.includes(from))throw Error(from);s=s.replace(from,()=>to)}
edit('function uniteSearchSources(',scSearchView.toString()+'\n'+useScSearch.toString()+'\nfunction uniteSearchSources(');
edit('const artistResults = reactExports.useMemo(()=>{',`const scView=useScSearch(sourceMode,submitted,soundCloudResults);
  const artistResults = reactExports.useMemo(()=>{
    if(scView)return scView.artists;`);
edit('[submitted,results,remoteArtistCards]','[submitted,results,remoteArtistCards,scView]');
edit('sourceMode !== "soundcloud" && artistResults.length > 0','artistResults.length > 0');
edit('sourceMode === "soundcloud" ? uniteSearchSources([],soundCloudResults)','sourceMode === "soundcloud" ? scView.tracks');
edit('if (method === "ready") initialize();',`if (method === "ready") {initialize();send("getCurrentSound");}
      if(method==="getCurrentSound" && value && (value.policy==="SNIP" || value.access==="preview" ||
        (value.full_duration>45000 && value.duration>=28000 && value.duration<=32000))){
        reloaded=true;retry();return;
      }`)
fs.writeFileSync(f,s)
})()
