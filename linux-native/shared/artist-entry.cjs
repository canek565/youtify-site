const fs=require("node:fs"),file=process.argv[2];
let s=fs.readFileSync(file,"utf8");
if(s.includes("async function completeArtistCatalog"))process.exit(0);
function edit(from,to){
 if(s.split(from).length!==2)throw Error("Missing unique artist marker: "+from);
 s=s.replace(from,()=>to);
}
async function completeArtistCatalog(api,name){
 const unified=name.trim().toLowerCase()==="zxcursed";
 const loaders=[()=>api.searchYoutube(name),()=>api.searchDeezer(name),()=>api.searchSongs(name)];
 const load=async fn=>{try{const rows=await fn();return Array.isArray(rows)?rows:[]}catch{return []}};
 const sets=await Promise.all(loaders.map(load));
 if(!unified)return sets;
 const sparse=new Set(sets.flat().filter(t=>trackArtistMatches(t.artist,name)).map(t=>canonicalTitle(t.title))).size<6;
 const pending=loaders.map(async(fn,i)=>{
   if(sets[i].length&&!sparse)return;
   const more=await load(i===2&&sets[i].length?()=>api.searchSongs(name,true):fn);
   const ids=new Set(sets[i].map(t=>t.id));
   sets[i]=sets[i].concat(more.filter(t=>!ids.has(t.id)));
 });
 if(sparse||sets.some(a=>!a.length)){
   let timer;
   await Promise.race([Promise.all(pending),new Promise(resolve=>{timer=setTimeout(resolve,1800)})]);
   clearTimeout(timer);
 }
 const all=sets.flat().filter(t=>trackArtistMatches(t.artist,name));
 const ids=new Set(all.map(t=>t.id));
 const previous=completeArtistCatalog.saved||[];
 sets[2]=sets[2].concat(previous.filter(t=>!ids.has(t.id)));
 completeArtistCatalog.saved=[...new Map([...all,...previous].map(t=>[t.id,t])).values()].slice(0,200);
 return sets;
}
const marker="function selectArtistResults(";
edit(marker,completeArtistCatalog.toString()+"\n"+marker);
const a=s.indexOf("    const [youtubeResult, deezerResult, songsResult]",s.indexOf("loadArtistTracks: async"));
const b=s.indexOf("    const tracks = sortTracksByPopularity",a);
if(a<0||b<a||b-a>1100)throw Error("Unexpected artist source block");
s=s.slice(0,a)+"    const [youtube,deezer,songs]=await completeArtistCatalog(api,artist.name);\n"+s.slice(b);
edit('    const name = trackArtistProfileName(track);\n    if (!meaningfulArtist(name)) return;','    const name = trackArtistProfileName(track);\n    if (!meaningfulArtist(name)) return;\n'+`
    if(name.trim().toLowerCase()==="zxcursed"){
      const same=a=>a.name?.trim().toLowerCase()==="zxcursed"&&a.source!=="soundcloud";
      const cached=artistResults.find(same);
      const remote=cached?[]:await window.api.searchArtists("zxcursed").catch(()=>[]);
      const profile=cached||selectArtistResults("zxcursed",[],remote).find(same)||artists.find(same);
      if(request!==artistNavigation.current)return;
      completeArtistCatalog.saved=[track,...(completeArtistCatalog.saved||[]).filter(t=>t.id!==track.id)].slice(0,200);
      if(profile){showArtist({...profile,name:"zxcursed"});return}
    }`);
fs.writeFileSync(file,s);
