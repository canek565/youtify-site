const fs=require("node:fs");
const [bundle,worker]=process.argv.slice(2);
let s=fs.readFileSync(worker,"utf8");
function edit(a,b){
 if(s.split(a).length!==2)throw Error(a);
 s=s.replace(a,()=>b);
}
s=s.replace(/if \(fs.existsSync\(modulePath\)\) for \(const slot of slots\) slot.boot\(\);/g,"// Start on demand.").replaceAll("for (const slot of slots) slot.boot();","");
edit("function createExtractorSlot(exe, modulePath) {","function createExtractorSlot(exe, modulePath, idleMs=45000) {\n  let idle;");
edit("    const worker = child;", "    clearTimeout(idle);\n      const worker = child;");
edit("        resolve(value);",`        if(child===worker && !signal.aborted){
          idle=setTimeout(()=>{
            if(child!==worker || pending)return;
            child=undefined;
            ready=false;
            worker.kill();
          },idleMs);
          idle.unref();
        }
        resolve(value);`);
edit("  return { boot, extract };","  return { extract };");
s=s.replace(/, createExtractorSlot\((exe|python), modulePath\)\]/,", createExtractorSlot($1, modulePath, 5000)]");
if(s.includes("slot.boot()")||!s.includes("modulePath, 5000"))throw Error("worker");
fs.writeFileSync(worker,s);
function trimAudioCache(map,kind){
 const engine=playbackEngine(),hidden=document.hidden;
 const limits=hidden?[12,20,96]:[40,40,384];
 if(!map.size)return;
 const ptr=engine?.cache_expiry_buffer?.(map.size);
 if(!ptr){
   while(map.size>limits[kind])map.delete(map.keys().next().value);
   return;
 }
 const rows=new Float64Array(engine.memory.buffer,ptr,map.size);
 let i=0;
 for(const value of map.values())rows[i++]=kind===0?value.expiresAt:kind===1?value:value.until;
 if(engine.trim_audio_cache(kind,hidden,map.size,Date.now())>0){
   i=0;
   for(const key of map.keys())if(!rows[i++])map.delete(key);
 }
}
s=fs.readFileSync(bundle,"utf8");
edit("  if (streamCache.size >= 48) streamCache.delete(streamCache.keys().next().value);","  streamCache.delete(key);");
edit("  streamCache.set(key, source);","  streamCache.set(key, source);\n  trimAudioCache(streamCache,0);");
edit("        if (unavailableStreams.size >= 40) unavailableStreams.delete(unavailableStreams.keys().next().value);","        unavailableStreams.delete(key);");
edit("        unavailableStreams.set(key, Date.now() + 30e3);","        unavailableStreams.set(key, Date.now() + 30e3);\n        trimAudioCache(unavailableStreams,1);");
edit("     if(checkedSources.size>=600)checkedSources.delete(checkedSources.keys().next().value);","     checkedSources.delete(key);");
edit("     for(const notify of job.listeners)notify(!!recording);","     trimAudioCache(checkedSources,2);\n     for(const notify of job.listeners)notify(!!recording);");
edit("function pumpSources(){",trimAudioCache.toString()+`
document.addEventListener("visibilitychange",()=>{
 if(!document.hidden){pumpSources();return;}
 trimAudioCache(streamCache,0);
 trimAudioCache(unavailableStreams,1);
 trimAudioCache(checkedSources,2);
});
function pumpSources(){
 if(document.hidden)return;`);
fs.writeFileSync(bundle,s);
