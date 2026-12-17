const fs=require("node:fs");
const [bundle,main,...recordings]=process.argv.slice(2);
for(const file of recordings){
 const original=fs.readFileSync(file,"utf8");
 const updated=original.replaceAll("[track.originalTitle || track.title, track.album]","[track.originalTitle, track.title, track.album]");
 if(updated===original)throw Error("No live filter "+file);
 fs.writeFileSync(file,updated);
}
let s=fs.readFileSync(main,"utf8");
function edit(a,b){
 if(s.split(a).length!==2)throw Error(a);
 s=s.replace(a,()=>b);
}
const linux=s.includes('const requested = !concert && audioWorker.extract');
const start=s.indexOf(linux?"  const requested = !concert && audioWorker.extract":"  const worker = !liveFallback && audioWorker.extract");
const end=s.indexOf(" : null;",start);
if(start<0||end<start||end-start>300)throw Error("worker");
s=s.slice(0,start)+`  let workerTimer;
  const fast = ${linux?"concert":"liveFallback"} ? null : Promise.race([
    new Promise(resolve=>{workerTimer=setTimeout(resolve,require("../track-engine.cjs").startup_budget(1))}),
    Promise.any([direct,player]).then(()=>{throw Error("Direct audio ready")},()=>{})
  ]).then(()=>{
    sourceSignal.throwIfAborted();
    const task=audioWorker.extract(id,sourceSignal);
    if(!task)throw Error("No available worker");
    return task.then(${linux?"prepareExtractedAudio":"prepareAudio"}).then(url=>checkStream(url,1600));
  }).finally(()=>clearTimeout(workerTimer));` + s.slice(end+" : null;".length);
edit("    extraction.abort();","    clearTimeout(workerTimer);\n    extraction.abort();");
fs.writeFileSync(main,s);
s=fs.readFileSync(bundle,"utf8");
function studioQueries(track,title){
 const full=String(track.artist||"").trim();
 const lead=primaryCredit(track).split(/\s+(?:feat\.?|ft\.?|featuring)\s+/i)[0].trim() || full;
 const album=trackAlbumName(track);
 const core=lead+" "+title;
 const albumName=album.replace(/\s*[([](?:deluxe|expanded|special edition|anniversary|remaster)[^\])]*[\])]$/i,"").trim();
 const alternate=albumName && normalize(albumName)!==normalize(title) ?
   core+" "+albumName : core+" official audio";
 return {query:core,alternate,full:full+" "+title};
}
function studioShortcut(track,excluded){
 if(isLiveTrack(track)||api.isSelectedMusicEdit(track)||usesVideoCut(track))return null;
 const state=useStore.getState();
 const candidates=[state.results,state.playlistTracks,state.liked,state.homeMix];
 const title=normalize(api.playbackTitle(track));
 if(!title)return null;
 for(const list of candidates){
   if(!Array.isArray(list))continue;
   for(const item of list){
     if(!item || item===track)continue;
     const r=item.youtubeRecording || (item.platform==="youtube"?item:null);
     if(!r?.youtubeId || excluded.includes(r.youtubeId) || r.musicVideoType!=="MUSIC_VIDEO_TYPE_ATV")continue;
     if(!r.title||normalize(r.title).slice(0,4)!==title.slice(0,4)||isLiveTrack(r))continue;
     if(allowsEdition(track,r)&&compatibleGuests(track,r)&&api.matchesPlaybackRecording(track,r,false))return r;
   }
 }
 return null;
}
edit("function linkedYoutubeCandidate(track) {",studioQueries.toString()+"\n"+studioShortcut.toString()+"\nfunction linkedYoutubeCandidate(track) {");
edit('  const query = title && track.artist ? `${track.artist} ${title}` : "";\n  const album = trackAlbumName(track);\n  const albumQuery = query && album && normalize(album) !== normalize(title) ? query + " " + album : "";',
`  const queries=title && track.artist ? studioQueries(track,title) : {};
  const query=queries.query||"";
  const albumQuery=queries.alternate||"";
`);
if(linux){
 edit('const known = [remembered, linked].filter(candidate => candidate && !excluded.includes(candidate.youtubeId));',`const known = [remembered, linked].filter(candidate => candidate && !excluded.includes(candidate.youtubeId) && !isLiveTrack(candidate));
  if(!known.length){ const extra=studioShortcut(track,excluded);if(extra)known.push(extra); }`);
 edit('    const result=await Promise.any(pending)',`    if(query && queries.full!==query)pending.push(after(160).then(()=>search(()=>playbackSongs(queries.full),needsAlbumLength)));
    const result=await Promise.any(pending)`);
}else{
 edit("  const fromLinkedOrSearch = linked && !seen.has(linked.youtubeId) && !isLiveTrack(linked)\n    ? firstPlayable(tryCandidates([linked], false), findStudio, playbackHedgeDelay(2))\n    : findStudio();",`  const immediate=linked && !seen.has(linked.youtubeId) && !isLiveTrack(linked)?linked:studioShortcut(track,excluded);
  const findAll=()=>query && queries.full!==query
    ?firstPlayable(findStudio(),()=>searchAlbum(queries.full),160):findStudio();
  const fromLinkedOrSearch=immediate?firstPlayable(tryCandidates([immediate],false),findAll,playbackHedgeDelay(2)):findAll();`);
}
const commit='    const commit = playbackResultAction(requestId, playbackEpoch(), 0, 0, Boolean(full));';
edit(commit,`    // A concert must not outrun a verified studio result still being checked.
    if(full?.liveFallback && maySwitch && currentRequest() && !isLiveTrack(track)){
      let deadline;
      const studio=await Promise.race([
        lookupBackup(),
        new Promise(resolve=>{deadline=window.setTimeout(()=>resolve(null),750)})
      ]).finally(()=>window.clearTimeout(deadline));
      if(!currentRequest())return false;
      if(studio)return startSoundCloud(studio);
    }
`+commit);
fs.writeFileSync(bundle,s);

