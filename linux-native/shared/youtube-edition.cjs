const fs=require("fs");
const [bundle,...files]=process.argv.slice(2);
function editLabel(title,strip=false){
  let kind=0;
  const value=String(title||"").replace(/(?:\s*[(\[]\s*|\s+[-–—|]\s+)(?:(?:official|music|audio|video)\s+)*(uncensored|explicit|dirty|clean|censored|radio edit|radio version|без цензуры|с матом|с цензурой|без мата)(?:\s+(?:version|edit|lyrics|audio|video|music|official|версия))*\s*(?:[)\]]|$)/giu,(_,tag)=>{
    kind=/^(?:clean|censored|radio |с цензурой|без мата)/i.test(tag)?-1:1;
    return /^radio /i.test(tag)?_:"";
  });
  return strip?value.trim():kind;
}
function audioEdition(t){
  return editLabel(t?.originalTitle)||editLabel(t?.title)||(t?.isExplicit===true||t?.explicit===true?1:0);
}
function allowsEdition(track,candidate){
  return (audioEdition(track)<0)===(audioEdition(candidate)<0);
}
function preferOriginal(track,rows){
  return rows.filter(c=>allowsEdition(track,c)).sort((a,b)=>audioEdition(b)-audioEdition(a));
}
const helpers=[editLabel,audioEdition,allowsEdition,preferOriginal].map(f=>f.toString()).join("\n")+"\n";
for(const file of [...files,bundle]){
  let s=fs.readFileSync(file,"utf8");
  function sub(a,b){
    if(s.split(a).length!==2)throw Error(file+" "+a);
    s=s.replace(a,()=>b);
  }
  if(file!==bundle){
    const marker="function recordingTitle(value) {";
    sub(marker,helpers+marker+"\n  value=editLabel(value,true);");
    const match="function matchesPlaybackRecording(expected, candidate, liveFallback) {";
    sub(match,match+"\n  if(!allowsEdition(expected,candidate))return false;");
  }else{
    const marker="function linkedYoutubeCandidate(track) {";
    sub(marker,helpers+marker);
    const linux=s.includes("const tryStream = async (candidate, exact");
    if(linux){
      sub("return await Promise.any(pending).catch(() => null);",
          'const result=await Promise.any(pending).catch(() => null);\n    if(result || !query || inactive() || audioEdition(track)<0)return result;\n    return await search(()=>api.searchSongs(query+" explicit",true),needsAlbumLength).catch(()=>null);');
    }else{
      sub("if (studio) return studio;", 'if (studio) return studio;\n  if(query && !selection?.cancelled && audioEdition(track)>=0){\n    const original=await searchAlbum(query+" explicit");\n    if(original)return original;\n  }');
    }
    const guard=linux?'if(!isLiveTrack(track) && !compatibleGuests(track,candidate))':'if(!liveFallback && !isLiveTrack(track) && !compatibleGuests(track,candidate))';
    sub(guard,guard.replace("if(","if(!allowsEdition(track,candidate) || "));
    const line=s.match(/const ranked = (?:correctedMetadata|recoverLength) \? candidates : rankPlaybackCandidates[^\n;]+;/)[0];
    sub(line,line.replace("const ranked = ","const ranked = preferOriginal(track, ").replace(";",");"));
    const end=s.match(/const end = recordingBatchEnd\(ranked.length, offset,[^\n;]+;/)[0];
    sub(end,end.replace("const end","let end")+"\n      if(end>offset+1 && audioEdition(ranked[offset])>0 && !audioEdition(ranked[offset+1]))end=offset+1;");
  }
  fs.writeFileSync(file,s);
}
