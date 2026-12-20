(function patch(){
const fs=require('fs'),file=process.argv[2];let s=fs.readFileSync(file,'utf8');
function titleResults(query,rows){
  if(!query||!rows.length||/^(?:https?:\/\/|(?:www\.|on\.|m\.)?soundcloud\.com\/|snd\.sc\/|spotify:)/i.test(query.trim()))return rows;
  const terms=searchTrackWords(stripStudioAnnotation(query));
  const key=terms.join("");
  if(!key)return rows;
  const exact=[],partial=[],fuzzy=[];
  for(const row of rows){
    const artist=searchTrackWords(canonicalArtist(row.artist));
    const parts=String(row.title||"").split(/\s+[-–—]\s+/);
    if(parts.length>1 && artist.length && searchTrackWords(canonicalArtist(parts[0])).join("")===artist.join(""))parts.shift();
    const raw=parts.join(" - ");
    const title=searchTrackWords(canonicalTitle(raw));
    const full=searchTrackWords(raw);
    if(!full.length)continue;
    if(title.join("")===key||full.join("")===key){exact.push(row);continue;}
    const details=searchCatalogFeatures(terms,title,[],[],[]);
    if(details.matchesTitle){exact.push(row);continue;}
    if(full.some((_,start)=>terms.every((word,i)=>full[start+i]===word || (i===terms.length-1 && word.length>=3 && full[start+i]?.startsWith(word))))){
      partial.push(row);continue;
    }
    if(key===artist.join("")||key===searchTrackWords(row.album).join(""))continue;
    // An explicit artist prefix/suffix may qualify a title, never match by itself.
    if(artist.length && terms.length>artist.length){
      const pair=searchCatalogFeatures(terms,title,artist,artist,[]);
      if(pair.exactPair){exact.push(row);continue;}
      if(pair.fuzzyPair){fuzzy.push(row);continue;}
    }
    if(details.fuzzyTitle)fuzzy.push(row);
  }
  return exact.concat(partial,fuzzy);
}
const start=s.indexOf('    const score=new Map();',s.indexOf('const combinedTracks=reactExports.useMemo(')),end=s.indexOf('  },[submitted,sourceMode,results,soundCloudResults,searchLibraryMatches]);',start)
if(start<0||end<start||end-start>900)throw Error('sort');
s=s.slice(0,start)+'    return ordered;\n'+s.slice(end);
const p=s.indexOf('  const spotifyVisible = config.spotifyEnabled'),q=s.indexOf('  const preferenceLabel',p);
if(p<0||q<p||q-p>700)throw Error("search");
s=s.slice(0,p)+`  const spotifyVisible = reactExports.useMemo(()=>config.spotifyEnabled && (sourceMode==="all"||sourceMode==="spotify") ? titleResults(submitted,spotifyResults) : [],[config.spotifyEnabled,sourceMode,submitted,spotifyResults]);
  const filtered = reactExports.useMemo(()=>{
    const rows=sourceMode==="spotify"?[]:sourceMode==="soundcloud"?scView.tracks:
      sourceMode==="all"?combinedTracks:results.filter(t=>(t.availableOn??[t.platform]).includes(sourceMode));
    return titleResults(submitted,rows);
  },[submitted,sourceMode,scView,combinedTracks,results]);
`+s.slice(q);
s=s.replace('function rankTrackSearch(',()=>titleResults.toString()+'\nfunction rankTrackSearch(').replace('spotifyVisible.length === 0 && !loadingAlbums','spotifyVisible.length === 0 && !artistResults.length && !loadingAlbums')
if(!s.includes('function titleResults('))throw Error("missing title matcher")
fs.writeFileSync(file,s)
})()
