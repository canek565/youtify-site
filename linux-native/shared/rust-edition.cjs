const fs=require("node:fs");
function editionEngine(){
  return typeof recordingEngine==="function"?recordingEngine():globalThis[Symbol.for("youtify.track-engine")];
}
function nativeLabel(title,strip){
  const engine=editionEngine();
  if(!engine?.parse_edition)return null;
  const bytes=new TextEncoder().encode(title);
  const ptr=engine.edition_buffer(bytes.length);
  if(!ptr)return null;
  new Uint8Array(engine.memory.buffer,ptr,bytes.length).set(bytes);
  const result=engine.parse_edition();
  if(result<0)return null;
  return strip?new TextDecoder().decode(new Uint8Array(engine.memory.buffer,ptr,result>>>2)):(result&3)-1;
}
function nativeOrder(track,rows){
  const engine=editionEngine();
  if(!engine?.edition_order || rows.length>32768)return null;
  // Label parsing also uses the scratch buffer. Finish parsing before writing tags.
  const clean=audioEdition(track)<0;
  const tags=Uint8Array.from(rows,t=>audioEdition(t)+1);
  const ptr=engine.edition_buffer(tags.length*2);
  if(!ptr)return null;
  new Uint8Array(engine.memory.buffer,ptr,tags.length).set(tags);
  const count=engine.edition_order(tags.length,clean);
  if(count<0)return null;
  const result=new DataView(engine.memory.buffer,ptr,count*2);
  return Array.from({length:count},(_,i)=>rows[result.getUint16(i*2,true)]);
}
function nativeRelease(a,b,key){
  const engine=editionEngine();
  if(!engine?.same_release)return null;
  const fields=t=>[key(t.artist),key(primaryCredit(t)),key(t.album),
    Number(t.platform==="deezer"||String(t.id||"").startsWith("dz:")) |
    (Number(t.musicVideoType==="MUSIC_VIDEO_TYPE_ATV")<<1) |
    (Number(t.artistNames?.length>1)<<2)];
  const bytes=new TextEncoder().encode([...fields(a),...fields(b)].join("\0"));
  const ptr=engine.edition_buffer(bytes.length);
  if(!ptr)return null;
  new Uint8Array(engine.memory.buffer,ptr,bytes.length).set(bytes);
  const result=engine.same_release();
  return result<0?null:!!result;
}
for(const file of process.argv.slice(2)){
  let text=fs.readFileSync(file,"utf8");
  function before(marker,code){
    if(text.split(marker).length!==2)throw Error(file+" "+marker);
    text=text.replace(marker,()=>code+marker);
  }
  before("function editLabel(title,strip=false){",[editionEngine,nativeLabel,nativeOrder,nativeRelease].join("\n")+"\n");
  before("  let kind=0;","  const raw=String(title||'');\n  if(!/[([|–—-]/.test(raw))return strip?raw.trim():0;\n  const parsed=typeof nativeLabel==='function'?nativeLabel(raw,strip):null;\n  if(parsed!==null)return parsed;\n");
  before("  return rows.filter(c=>allowsEdition(track,c))","  const indices=nativeOrder(track,rows);\n  if(indices!==null)return indices;\n");
  before(" if(!key(a.artist))return false;"," const matched=nativeRelease(a,b,key);\n if(matched!==null)return matched;\n");
  fs.writeFileSync(file,text);
}
