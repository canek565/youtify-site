const fs=require("node:fs"),path=require("node:path");
let engine;
function call(operation,input,opcode=0){
  if(engine===null)return;
  try {
    if(!engine)engine=new WebAssembly.Instance(new WebAssembly.Module(
      fs.readFileSync(path.join(__dirname,"catalog-backend.wasm"))
    )).exports;
    const ptr=engine.reserve(input.length);
    if(!ptr)return;
    new Uint8Array(engine.memory.buffer,ptr,input.length).set(input);
    const size=engine.discord_message(operation,opcode);
    if(!size)return;
    const bytes=Buffer.from(engine.memory.buffer,engine.output(),size);
    return operation===1 ? Buffer.from(bytes) : JSON.parse(bytes.toString("utf8"));
  }catch{
    engine=null;
  }
}
exports.activity=(track,playing,progressMs,now)=>{
  const {title,artist,platform,album,artwork,durationMs,externalUrl}=track||{};
  return call(0,Buffer.from(JSON.stringify({track:track?{title,artist,platform,album,artwork,durationMs,externalUrl}:null,playing,progressMs,now})));
};
exports.pack=(op,data)=>call(1,data,op);
exports.read=bytes=>call(2,bytes.subarray(0,8*1024*1024+8));
