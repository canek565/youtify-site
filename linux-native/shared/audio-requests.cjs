"use strict";
const engine=require("./track-engine.cjs");
function registerAudioRequests(ipc, resolve) {
  const controllers=new Map();
  function request(token,cancel) {
    if(typeof token!=="string" || token.length!==36)return 0;
    const ptr=engine.request_token_buffer();
    const bytes=new Uint8Array(engine.memory.buffer,ptr,36);
    for(let i=0;i<36;i++){
      const c=token.charCodeAt(i);
      if(c>127)return 0;
      bytes[i]=c;
    }
    return engine.audio_request(cancel);
  }
  ipc.handle("youtube:cancel",(_event,token)=>{
    const handle=request(token,true);
    if(handle>0) controllers.get(handle)?.abort();
  });
  ipc.handle("youtube:stream",async(_event,id,options)=>{
    const handle=request(options?.playbackToken,false);
    if(handle<0)return null;
    if(!handle)return resolve(id,options);
    let controller=controllers.get(handle);
    if(!controller){
      controller=new AbortController();
      controllers.set(handle,controller);
    }
    try{
      const result=await resolve(id,options,controller.signal);
      return controller.signal.aborted ? null : result;
    }finally{
      if(engine.finish_audio_request(handle))controllers.delete(handle);
    }
  });
}
module.exports={registerAudioRequests};
