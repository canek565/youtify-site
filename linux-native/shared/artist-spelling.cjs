const fs=require("fs");
const file=process.argv[2];
let code=fs.readFileSync(file,"utf8").replaceAll("\r\n","\n");
const anchor='  return target.length >= 3 && key.startsWith(target) ? 1 : 0;';
const hook='  const artistResults = useStore((state) => state.artistResults);\n  const submitted = useStore(state => state.submittedQuery);';
if(code.split(anchor).length!==2||code.split(hook).length!==2)throw Error("Missing artist search");
code=code.replace(anchor,`  if(target.length>=3 && key.startsWith(target))return 1;
  if(target.length<5 || target.length>64 || Math.abs(key.length-target.length)>1 || key.includes(":") || target.includes(":"))return 0;
  let a=key,b=target;
  if(a.length>b.length)[a,b]=[b,a];
  let i=0;
  while(i<a.length && a[i]===b[i])i++;
  if(a.length!==b.length)return Number(a.slice(i)===b.slice(i+1));
  return Number(a.slice(i+1)===b.slice(i+1) ||
    (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2)));`);
code=code.replace(hook,`  const remoteArtistCards = useStore((state) => state.artistResults);
  const submitted = useStore(state => state.submittedQuery);
  const artistResults = reactExports.useMemo(()=>{
    if (!submitted || remoteArtistCards.some(a=>artistSearchScore(a.name,submitted)===2)) return remoteArtistCards;
    const matching=results.filter(t=>artistSearchScore(trackArtistProfileName(t),submitted)>0);
    if(!matching.length)return remoteArtistCards;
    const inferred=deriveArtists(matching);
    const seen=new Set(remoteArtistCards.map(a=>artistProfileKey(a.name)));
    return [...remoteArtistCards,...inferred.filter(a=>!seen.has(artistProfileKey(a.name)))];
  },[submitted,results,remoteArtistCards]);`);
fs.writeFileSync(file,code);
