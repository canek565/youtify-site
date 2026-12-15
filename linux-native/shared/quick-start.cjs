const fs=require("node:fs");
const [bundle,main]=process.argv.slice(2);
let s=fs.readFileSync(main,"utf8");
function edit(a,b){
 if(s.split(a).length!==2) throw Error(a);
 s=s.replace(a,()=>b);
}
const timer=s.includes("fallbackTimer = setTimeout(resolve, extractorHedgeDelay)")?"fallbackTimer":"timer";
const i=s.indexOf("  const downloader = fast ? Promise.race([");
const j=s.indexOf("  let selected = null;",i);
if(i<0||j<i||j-i>650)throw Error("transport");
s=s.slice(0,i)+`  // Launch the heavier extractor only if all fast attempts failed or stalled.
  const fastAttempts=[direct,player,fast].filter(Boolean);
  const downloader=Promise.race([
    new Promise(resolve=>{ ${timer}=setTimeout(resolve,extractorHedgeDelay); }),
    Promise.any(fastAttempts).then(()=>{throw new Error("Already playing")},()=>{})
  ]).then(regular);
`+s.slice(j);
fs.writeFileSync(main,s);
s=fs.readFileSync(bundle,"utf8");
const searches=new Map();
function playbackSongs(phrase){
 const now=performance.now();
 const active=searches.get(phrase);
 if(active && now-active.at<1200)return active.task;
 const entry={at:now};
 entry.task=api.searchSongs(phrase,true).finally(()=>{
   if(searches.get(phrase)===entry)searches.delete(phrase);
 });
 searches.set(phrase,entry);
 return entry.task;
}
if(s.includes("const lookupSongs = phrase =>"))edit("songs.set(phrase, api.searchSongs(phrase, true)","songs.set(phrase, playbackSongs(phrase)");
else edit("songs ??= api.searchSongs(query, true)","songs ??= playbackSongs(query)");
edit("const rows=await api.searchSongs(query,true);","const rows=await playbackSongs(query);");
edit("function requestPlaybackStream(", "const pendingSongQueries=new Map();\n"+playbackSongs.toString().replaceAll("searches.","pendingSongQueries.")+"\nfunction requestPlaybackStream(");
const resolveLine=s.split(/\r?\n/).find(line=>line.includes('const youtube = resolveYoutube(track, excluded,'));if(!resolveLine)throw Error('resolve');edit(resolveLine,`    if(fallback && state.config.platformPreference==="auto" && !linkedYoutubeCandidate(track)){
      const known=officialSoundCloudRecording(fallback);
      if(known)return startSoundCloud(known);
    }
${resolveLine}`);
const a=s.indexOf("    let timeout;",s.indexOf("const fallback = !skipWidget && !requestedLive && !prefer"));
const b=s.indexOf("    const commit = playbackResultAction",a);
if(a<0||b<a||b-a>420)throw Error("fallback");
s=s.slice(0,a)+`    let lookupTimer, fallbackTimer, alternateSearch, backup;
    const maySwitch=!prefer && state.config.platformPreference==="auto" && !skipWidget && !requestedLive && track.platform!=="soundcloud";
    const currentRequest=()=>requestId===playbackEpoch();
    const lookupBackup=()=>alternateSearch??=findOfficialSoundCloudAlternate(track).catch(()=>null);
    const attempts=[youtube];
    if(maySwitch){
      const never=new Promise(()=>{});
      const lookup=fallback?Promise.resolve(officialSoundCloudRecording(fallback)):
        new Promise(resolve=>{lookupTimer=window.setTimeout(()=>resolve(currentRequest()?lookupBackup():null),850)});
      attempts.push(Promise.all([lookup,new Promise(resolve=>{
        fallbackTimer=window.setTimeout(resolve,fallback?1450:2250);
      })]).then(([url])=>{
        if(!url||!currentRequest())return never;
        backup=url;
        return null;
      }));
    }
    const full=await Promise.race(attempts).finally(()=>{
      window.clearTimeout(lookupTimer);window.clearTimeout(fallbackTimer);
    });
`+s.slice(b);
edit("const alternate = fallback ? officialSoundCloudRecording(fallback) : await (preferredRecording || findOfficialSoundCloudAlternate(track));","const alternate = backup || (fallback ? officialSoundCloudRecording(fallback) : await (preferredRecording || lookupBackup()));");
fs.writeFileSync(bundle,s);


