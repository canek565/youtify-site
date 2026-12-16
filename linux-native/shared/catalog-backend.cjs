"use strict";
const fs=require("node:fs"),path=require("node:path");
let compiled,instance,releaseTimer;
// Operations are synchronous. All callers copy the result before returning.
function engine(){
  compiled??=new WebAssembly.Module(fs.readFileSync(path.join(__dirname,"catalog-backend.wasm")));
  instance??=new WebAssembly.Instance(compiled).exports;
  return instance;
}
function release(){
  if(!instance)return;
  clearTimeout(releaseTimer);
  // Wasm memory cannot shrink. Retire large arenas after a burst of requests.
  const delay=instance.memory.buffer.byteLength>4*1024*1024?2000:45000;
  releaseTimer=setTimeout(()=>{instance=undefined},delay);
  releaseTimer.unref();
}
function put(e,text){
  const length=Buffer.byteLength(text);
  const ptr=e.reserve(length);
  if(!ptr)return false;
  Buffer.from(e.memory.buffer,ptr,length).write(text);
  return true;
}
function read(e,size){
  return JSON.parse(Buffer.from(e.memory.buffer,e.output(),size).toString("utf8"));
}
function catalog(kind,items,options={}){
  const scan=kind>=5 && kind<=10;
  if(!scan && (!Array.isArray(items) || !items.length))return [];
  try{
    const text=scan?(typeof items==="string"?items:JSON.stringify(items)):JSON.stringify({items,...options});
    const e=engine();
    if(!put(e,text))return null;
    const size=e.convert(kind);
    if(!size)return null;
    const result=read(e,size);
    return Array.isArray(result)?result:null;
  }catch{return null}
  finally{release()}
}
catalog.engine=engine;
catalog.release=release;
catalog.search={
  get(key){
    try{
      const e=engine();
      if(!put(e,key))return;
      const size=e.search_entry(Buffer.byteLength(key),Date.now(),0);
      if(size)return read(e,size);
    }catch{}finally{release()}
  },
  set(key,value){
    try{
      const text=key+JSON.stringify(value);
      if(Buffer.byteLength(text)>192*1024)return;
      const e=engine();
      if(put(e,text))e.search_entry(Buffer.byteLength(key),Date.now(),value.until??value.expiresAt);
    }catch{}finally{release()}
  }
};
module.exports=catalog;
