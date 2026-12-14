const fs=require("node:fs");
const [bundle,...records]=process.argv.slice(2);
async function cleanAlternative(track,excluded,selection){
  if(selection?.cancelled || isLiveTrack(track) || audioEdition(track)<0)return null;
  const artist=primaryCredit(track);
  const base=editLabel(track.title,true).replace(/\s*\((?:feat\.?|ft\.?)\s+[^)]+\)$/i,"");
  if(!base || !artist)return null;
  const desired={...track,originalTitle:null,title:editLabel(track.title,true)+" (Clean)",cleanFallback:true};
  const query=artist+" "+base+" clean";
  const attempt=async candidate=>{
    const id=candidate?.youtubeId;
    if(!id || excluded.includes(id) || selection?.cancelled || audioEdition(candidate)>=0 ||
      isLiveTrack(candidate) || !api.matchesPlaybackRecording(desired,candidate,false))throw Error("Different edition");
    const url=await requestPlaybackStream(selection,id,{studioOnly:true,liveFallback:false,
      musicVideoType:candidate.musicVideoType,expected:desired,catalog:candidate});
    if(!url || selection?.cancelled)throw Error("Clean audio unavailable");
    return {url,youtubeId:id,recording:candidate,liveFallback:false,albumDuration:false};
  };
  // Interscope publishes this radio edit under the shortened name Dre Day.
  if(/^dr\.? dre$/i.test(artist) && /^fuck wit dre day(?: \(and everybody['’]s celebratin['’]?\))?$/i.test(base)
    && Math.abs(track.durationMs-292000)<=2500){
    const known=await attempt({...desired,id:"yt:0xS9hvs5F7s",youtubeId:"0xS9hvs5F7s",platform:"youtube",
      musicVideoType:"MUSIC_VIDEO_TYPE_OMV"}).catch(()=>null);
    if(known)return known;
  }
  const seen=new Set();
  const find=async rows=>Promise.any(rows.filter(c=>{
    if(!c.youtubeId || seen.has(c.youtubeId) || audioEdition(c)>=0 || !api.matchesPlaybackRecording(desired,c,false))return false;
    seen.add(c.youtubeId);return true;
  }).slice(0,3).map(attempt));
  return Promise.any([api.searchSongs(query,true).then(find),api.searchStudio(query).then(find)]).catch(()=>null);
}
for(const file of [bundle,...records]){
 let s=fs.readFileSync(file,"utf8");
 function insert(marker,value){
   if(s.split(marker).length!==2)throw Error(file+" "+marker);
   s=s.replace(marker,()=>value);
 }
 if(file===bundle){
   const start="function linkedYoutubeCandidate(track) {";
   insert(start,cleanAlternative.toString()+"\n"+start);
   if(s.includes("async function findPrimaryRecording(track, excluded, selection)")){
     const line='return await search(()=>api.searchSongs(query+" explicit",true),needsAlbumLength).catch(()=>null);';
     insert(line,'const explicit=await search(()=>api.searchSongs(query+" explicit",true),needsAlbumLength).catch(()=>null);\n    return explicit || await cleanAlternative(track,excluded,selection);');
   }else{
     const line="if (phase(true)";
     const marker="if (!phase(true)) return null;";
     insert(marker,"const clean=await cleanAlternative(track,excluded,selection);\n  if(clean)return clean;\n  "+marker);
   }
 }else{
   const marker="function isPublishedStudioRecording(id, metadata, expected) {";
   insert(marker,marker+`
  if(id==="0xS9hvs5F7s" && expected?.cleanFallback){
    return /^dr\\.? dre$/i.test(primaryCredit(expected)) &&
      /^fuck wit dre day(?: \\(and everybody['’]s celebratin['’]?\\))?(?: \\(feat\\. jewell\\))? \\(clean\\)$/i.test(expected.title) &&
      Math.abs(expected.durationMs-292000)<=2500 &&
      /^Dre Day by Dr\\. Dre ft\\. Snoop Dogg \\| Interscope$/i.test(metadata?.title) &&
      Math.abs(Number(metadata.duration || metadata.lengthSeconds)-282)<=3 && !hasLiveMetadata(metadata);
  }`);
   const check=s.includes("if (matchesPlaybackRecording(expected, candidate, liveFallback)) return true;")?"if (matchesPlaybackRecording(expected, candidate, liveFallback)) return true;":"if (matchesPlaybackRecording(expected, candidate, false)) return true;";
   insert(check,`if(expected?.cleanFallback && !liveFallback && audioEdition(catalog)<0 && !audioEdition(candidate)
    && matchesPlaybackRecording(expected,catalog,false))candidate.title+=" (Clean)";
  `+check);
 }
 fs.writeFileSync(file,s);
}

