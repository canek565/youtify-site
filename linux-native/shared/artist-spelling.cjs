const fs=require("fs");
const file=process.argv[2];
let code=fs.readFileSync(file,"utf8").replaceAll("\r\n","\n");
const hook='  const artistResults = useStore((state) => state.artistResults);\n  const submitted = useStore(state => state.submittedQuery);';
const start=code.indexOf("function artistSearchScore("),end=code.indexOf("function trackArtistMatches",start);
if(start<0||end<start)throw Error("Missing artist search");
code=code.slice(0,start)+`function artistSearchScore(value, query) {
  const key=artistProfileKey(value),target=artistProfileKey(query);
  if(!key || !target)return 0;
  if(key===target)return 1000;
  if(key.includes(":") || target.includes(":"))return 0;
  const engine=playbackEngine();
  if(!engine?.artist_similarity || key.length>96 || target.length>96)return target.length>=3 && key.startsWith(target)?500:0;
  const input=new Uint32Array(engine.memory.buffer,engine.artist_name_input(),192);
  let n=0,m=0;
  for(const ch of key)input[n++]=ch.codePointAt(0);
  for(const ch of target)input[96+m++]=ch.codePointAt(0);
  return engine.artist_similarity(n,m);
}
`+code.slice(end);
code=code.replace('artistSearchScore(canonicalTitle(track.title), query) === 2','artistSearchScore(canonicalTitle(track.title), query) === 1000');
const first=code.includes(hook)?code.indexOf(hook):code.indexOf('  const remoteArtistCards =');
const last=code.indexOf('  const userPlaylists =',first);
if(first<0||last<first)throw Error("Missing artist cards");
code=code.slice(0,first)+`  const remoteArtistCards = useStore((state) => state.artistResults);
  const submitted = useStore(state => state.submittedQuery);
  const artistResults = reactExports.useMemo(()=>{
    if (!submitted) return remoteArtistCards;
    const matching=results.filter(t=>artistSearchScore(trackArtistProfileName(t),submitted)>0);
    const seen=new Set(remoteArtistCards.map(a=>artistProfileKey(a.name)));
    const extra=deriveArtists(matching).filter(a=>!seen.has(artistProfileKey(a.name)));
    return sortByNumericRank([...remoteArtistCards,...extra],a=>artistSearchScore(a.name,submitted),a=>Number(a.popularity)||0);
  },[submitted,results,remoteArtistCards]);
  const searchLibraryMatches=useStore(state=>state.searchLibraryMatches);
  const combinedTracks=reactExports.useMemo(()=>{
    if(sourceMode!=="all" || !submitted)return results;
    const ordered=soundCloudResults.length ? rankTrackSearch(submitted,[...results,...soundCloudResults],searchLibraryMatches) : results;
    const score=new Map();
    const match=t=>{
      if(!score.has(t.artist))score.set(t.artist,artistSearchScore(trackArtistProfileName(t),submitted));
      return score.get(t.artist);
    };
    if(!ordered.some(t=>match(t)>=750))return ordered;
    const index=new Map(ordered.map((t,i)=>[t,i]));
    return sortByNumericRank(ordered,match,t=>-index.get(t));
  },[submitted,sourceMode,results,soundCloudResults,searchLibraryMatches]);
`+code.slice(last);
code=code.replace('[...results.slice(0, 4), ...soundCloudResults, ...results.slice(4)]','combinedTracks');
fs.writeFileSync(file,code);
