const fs=require("node:fs");
function studioEngine(){
 return typeof recordingEngine==="function"?recordingEngine():globalThis[Symbol.for("youtify.track-engine")];
}
function writeStudioInput(engine,value){
 if(!engine?.studio_input || !value || value.length>2097152)return false;
 const bytes=new TextEncoder().encode(value);
 const ptr=engine.studio_input(bytes.length);
 if(!ptr)return false;
 new Uint8Array(engine.memory.buffer,ptr,bytes.length).set(bytes);
 return true;
}
function studioIndex(){
 const engine=studioEngine();
 if(!engine?.studio_build)return null;
 if(studioIndex.ready===engine)return engine;
 const rows=publishedRecordings.map(r=>[r.youtubeId,JSON.stringify([r.artist,r.title]),r.durationMs,
   r.queries.map(a=>"+"+compactName(a)).join("|"),r.titles.map(compactName).join("|")].join("\t"));
 if(!writeStudioInput(engine,rows.join("\n")) || engine.studio_build()!==rows.length)return null;
 studioIndex.ready=engine;
 return engine;
}
function studioRows(key){
 const engine=studioIndex();
 if(!engine || !writeStudioInput(engine,key))return null;
 const result=[];
 for(let i=0;i<publishedRecordings.length;i++){
   const row=engine.studio_lookup(i);
   if(!row)break;
   result.push(publishedRecordings[row-1]);
 }
 return result;
}
function studioEntry(id,metadata){
 if(!metadata?.title || typeof id!=="string" || id.includes("\t") || hasLiveMetadata(metadata))return null;
 const duration=Number(metadata.duration || metadata.lengthSeconds)*1000;
 const title=compactName(metadata.track || metadata.title);
 const engine=studioIndex();
 if(engine && writeStudioInput(engine,id+"\t"+title)){
   return publishedRecordings[engine.studio_verify(duration)-1];
 }
 const entry=publishedRecordings.find(r=>r.youtubeId===id);
 return entry && Math.abs(duration-entry.durationMs)<=3500 && entry.titles.some(t=>compactName(t)===title)?entry:null;
}
function checkMaskedStudioTitle(unmasked,title){
 if(!/[*•●]/u.test(title))return false;
 const engine=studioEngine();
 if(!engine?.studio_masked_title)return null;
 const words=title.match(/[\p{L}\p{N}*•●]+/gu)||[];
 const tokens=words.map(w=>w.split(/[*•●]/u).map(compactName).join("*"));
 return writeStudioInput(engine,unmasked+"\t"+tokens.join(" ")) ? !!engine.studio_masked_title() : null;
}
for(const file of process.argv.slice(2)){
 let s=fs.readFileSync(file,"utf8");
 function edit(old,value){
   if(s.split(old).length!==2)throw Error(file+": "+old);
   s=s.replace(old,()=>value);
 }
 const helpers=[studioEngine,writeStudioInput,studioIndex,studioRows,studioEntry,checkMaskedStudioTitle];
 edit("function matchesMaskedTitle(",helpers.map(String).join("\n")+"\nfunction matchesMaskedTitle(");
 edit('  let pattern = "";\n  let masks = 0;',`  const matched=checkMaskedStudioTitle(unmasked,title);
  if(matched!==null)return matched;
  let pattern = "";
  let masks = 0;`);
 const full=s.includes("function findPublishedAlternatives(");
 const find="  const published = publishedRecordings.find(";
 edit(find,full?`  const rows=studioRows(key);
  if(rows!==null)return rows.map(publishedTrack);
`+find:`  const rows=studioRows(key);
  const published = rows!==null?rows[0]:publishedRecordings.find(`);
 const i=s.indexOf("  const entry = publishedRecordings.find(recording => recording.youtubeId === id);");
 const j=s.indexOf("  const authors = trackCredits(",i);
 if(i<0||j<i||j-i>600)throw Error(file);
 s=s.slice(0,i)+"  const entry=studioEntry(id,metadata);\n  if(!entry)return false;\n"+s.slice(j);
 edit("  return Math.abs(duration - entry.durationMs) <= 3500 &&\n    entry.titles.some(value => compactName(value) === title) &&\n    compatibleCredits", "  return compatibleCredits");
 fs.writeFileSync(file,s);
}
