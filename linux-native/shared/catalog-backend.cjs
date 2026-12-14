"use strict";
const fs=require("node:fs");
const path=require("node:path");
let engine;
function catalog(kind,items,options={}){
  const scan=kind===5 || kind===6;
  if(!scan && (!Array.isArray(items) || !items.length))return [];
  if(engine===null)return null;
  try {
    if(!engine){
      const binary=fs.readFileSync(path.join(__dirname,"catalog-backend.wasm"));
      engine=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
    }
    const input=Buffer.from(scan ? (typeof items==="string"?items:JSON.stringify(items)) : JSON.stringify({items,...options}));
    const ptr=engine.reserve(input.length);
    if(!ptr)return null;
    new Uint8Array(engine.memory.buffer,ptr,input.length).set(input);
    const len=engine.convert(kind);
    if(!len)return null;
    const result=JSON.parse(Buffer.from(engine.memory.buffer,engine.output(),len).toString("utf8"));
    return Array.isArray(result)?result:null;
  }catch(e){
    // A damaged binary must not prevent searches or audio recovery.
    if(!engine)engine=null;
    return null;
  }
}
module.exports=catalog;
