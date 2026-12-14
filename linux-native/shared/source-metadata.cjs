const fs=require("node:fs");
function sourceMetadataKind(metadata,musicVideoType){
 const engine=typeof recordingEngine==="function"?recordingEngine():globalThis[Symbol.for("youtify.track-engine")];
 if(!metadata||!engine?.source_metadata_kind)return -1;
 const channel=metadata.channel||metadata.uploader||metadata.author||"";
 const flags=Number(isLiveTrack(metadata) || (strictSourceVideo && isLiveTrack({title:channel}))) |
    (Number(!!(metadata.is_live||metadata.isLive||metadata.isLiveNow||metadata.isUpcoming))<<1) |
    (Number(!!(metadata.was_live||metadata.isLiveContent))<<2) |
    (Number(hasExcerptLabel(metadata))<<3) |
    (Number(musicVideoType==="MUSIC_VIDEO_TYPE_ATV")<<4) |
    (Number(musicVideoType==="MUSIC_VIDEO_TYPE_OMV")<<5) |
    (Number(!!metadata.channel_is_verified)<<6) |
    (Number(!!(metadata.track&&metadata.artist&&metadata.album))<<7) |
    (Number(strictSourceVideo)<<8);
 const fields=[metadata.title,channel,metadata.description||metadata.shortDescription,metadata.live_status];
 const bytes=new TextEncoder().encode(fields.map(v=>String(v||"").replaceAll("\0"," ")).join("\0"));
 const ptr=engine.source_metadata_buffer(bytes.length);
 if(!ptr)return -1;
 new Uint8Array(engine.memory.buffer,ptr,bytes.length).set(bytes);
 return engine.source_metadata_kind(flags,Array.isArray(metadata.chapters)?metadata.chapters.length:0);
}
for(const file of process.argv.slice(2)){
 let t=fs.readFileSync(file,"utf8");
 const strict=t.includes('musicVideoType === "MUSIC_VIDEO_TYPE_OMV"');
 const marker="function hasLiveMetadata(metadata) {";
 if(!t.includes(marker))throw Error(file);
 t=t.replace(marker,()=>"const strictSourceVideo="+strict+";\n"+sourceMetadataKind.toString()+"\n"+marker);
 for(const [name,bit] of [["hasLiveMetadata",1],["isStudioRecording",2],["isRecordedConcert",4]]){
   const args=name==="isStudioRecording"?"metadata, musicVideoType":"metadata";
   const anchor="function "+name+"("+args+") {";
   if(t.split(anchor).length!==2)throw Error(file+anchor);
   t=t.replace(anchor,()=>anchor+"\n  const kind=sourceMetadataKind("+args+");\n  if(kind>=0)return Boolean(kind & "+bit+");");
 }
 fs.writeFileSync(file,t);
}
