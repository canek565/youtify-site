"use strict";
const fs=require("node:fs/promises"),path=require("node:path"),os=require("node:os");
const run=require("node:util").promisify(require("node:child_process").execFile);
const {playbackStream,savePlaybackSource}=require("./mp3-download.cjs");
const jobs=new Map();
const helper=process.platform==="win32" ? path.join(__dirname,"youtify-audio-stream.exe") :
  path.resolve(__dirname,"../..","youtify-linux-"+({x64:"x86_64",arm64:"aarch64"}[process.arch]));
const opts={windowsHide:true,maxBuffer:16*1024*1024};
function parseSrt(text){
  const output=require("node:child_process").execFileSync(helper,["--transcribe","parse"],{...opts,input:text,timeout:10000});
  return JSON.parse(output);
}
async function native(args,timeout){
  const {stdout}=await run(helper,["--transcribe",...args],{...opts,timeout});
  return JSON.parse(stdout);
}
async function recognize(stream,open){
  const check=await native(["check"],45000);
  if(check.status!=="ready")return check;
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),"youtify-lyrics-"));
  try{
    const ext=await savePlaybackSource(stream,path.join(dir,"source"),open);
    return await native(["recognize",dir,ext],1310000);
  }finally{await fs.rm(dir,{recursive:true,force:true});}
}
function transcribe(value,port,open,start){
  const stream=playbackStream(value,port);
  if(!stream)return {status:"failed"};
  const id=stream.searchParams.get("key");
  if(jobs.has(id))return jobs.get(id);
  if(!start || [...jobs.values()].some(j=>j.status==="scanning"))return {status:"busy"};
  const job={status:"scanning"};
  jobs.set(id,job);
  recognize(stream,open).catch(()=>({status:"failed"})).then(result=>{
    jobs.set(id,result);
    setTimeout(()=>jobs.delete(id),result.status==="synced"?1800000:5000).unref();
  });
  return job;
}
module.exports={transcribe,parseSrt};
