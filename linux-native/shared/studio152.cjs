const fs=require("fs");
const [bundle,recordings]=process.argv.slice(2);
let s=fs.readFileSync(bundle,"utf8"),db=fs.readFileSync(recordings,"utf8");
const win=s.includes("if (!phase(true)) return null;");
const marker=win?"  if (!phase(true)) return null;":"  const fallback = phase(true);";
if(!s.includes(marker)||!db.includes("const publishedRecordings = ["))throw Error("Missing studio anchors");
const extra=`  if(!requestedLive && !selection?.cancelled && track.artist && !isLiveTrack(track) && ${win?"!studioOnly":"action===2 && allowLive"}){
    const title=api.playbackTitle(track);
    const artist=track.artistNames?.[0] || track.artist;
    const phrase=[title,artist,track.album && normalize(track.album)!==normalize(title)?track.album:""].filter(Boolean).join(" ");
    const retry=async ()=>{
      const songs=await api.searchSongs(phrase,true).catch(()=>[]);
      if(selection?.cancelled)return null;
      const candidates=songs.filter(r=>r?.youtubeId && !excluded.includes(r.youtubeId) &&
        r.musicVideoType==="MUSIC_VIDEO_TYPE_ATV" && !isLiveTrack(r) &&
        compatibleGuests(track,r) && allowsEdition(track,r) && api.matchesPlaybackRecording(track,r,false));
      const ids=new Set();
      const choices=candidates.filter(r=>!ids.has(r.youtubeId)&&ids.add(r.youtubeId)).slice(0,2);
      return Promise.any(choices.map(async r=>{
        const url=await requestPlaybackStream(selection,r.youtubeId,{studioOnly:true,liveFallback:false,
          musicVideoType:r.musicVideoType,catalog:r,expected:track,channelVerified:r.channelVerified});
        if(!url||selection?.cancelled)throw Error("Studio unavailable");
        return {url,youtubeId:r.youtubeId,recording:r,liveFallback:false};
      })).catch(()=>null);
    };
    const alternate=await retry().catch(()=>null);
    if(alternate)return alternate;
  }
`;
s=s.replace(marker,()=>extra+marker);
const anchor="const publishedRecordings = [";
db=db.replace(anchor,anchor+'\n  { youtubeId: "ikFFVfObwss", title: "Highway to Hell", artist: "AC/DC", album: "Highway to Hell", durationMs: 208000, queries: ["AC/DC","ACDC"], titles: ["Highway to Hell"], audio: true },');
fs.writeFileSync(bundle,s);
fs.writeFileSync(recordings,db);
