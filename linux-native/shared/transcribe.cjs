"use strict";
const fs=require("node:fs/promises"),path=require("node:path"),os=require("node:os");
const run=require("node:util").promisify(require("node:child_process").execFile);
const {playbackStream,savePlaybackSource}=require("./mp3-download.cjs");
const jobs=new Map();
function parseSrt(text){
  const lines=[];
  for(const block of text.trim().split(/\r?\n\s*\r?\n/)){
    const m=block.match(/^(?:\d+\s+)?(\d+):(\d\d):(\d\d)[,.](\d{3})\s*-->[^\n]*\n([\s\S]+)/);
    if(!m)continue;
    const time=3600*Number(m[1])+60*Number(m[2])+Number(m[3])+Number(m[4])/1000;
    const words=m[5].replace(/\s+/g," ").trim();
    if(words && !/^\[[^\]]+\]$/.test(words) && time>=(lines.at(-1)?.time||0)){const e=block.match(/-->\s*(\d+):(\d\d):(\d\d)[,.](\d{3})/);lines.push({time,text:words,end:e?3600*Number(e[1])+60*Number(e[2])+Number(e[3])+Number(e[4])/1000:undefined});}
  }
  return lines;
}
async function recognize(stream,open){
  const ffmpeg=process.env.YOUTIFY_FFMPEG||"ffmpeg";
  const model=process.env.YOUTIFY_WHISPER_MODEL;
  const whisper=process.env.YOUTIFY_WHISPER||(model?"whisper-cli":"whisper");
  const opts={windowsHide:true,timeout:20000,maxBuffer:2097152};
  try{
    await run(ffmpeg,["-version"],opts);
    if(model)await fs.access(model);
    await run(whisper,["--help"],opts);
  }catch{return {status:"tools"};}
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),"youtify-lyrics-"));
  try{
    const input=path.join(dir,"source"),out=path.join(dir,"voice"),wav=out+".wav";
    const ext=await savePlaybackSource(stream,input,open);
    const format=({webm:"matroska",m4a:"mov",ogg:"ogg",mp3:"mp3",aac:"aac"})[ext];
    if(!format)return {status:"failed"};
    await run(ffmpeg,["-nostdin","-v","error","-protocol_whitelist","file","-f",format,"-i",input,"-t","1200","-vn","-ar","16000","-ac","1","-c:a","pcm_s16le",wav],{...opts,timeout:90000});
    const args=model?["-m",model,"-l","auto","-osrt","-of",out,"-f",wav]:
      [wav,"--model","base","--task","transcribe","--output_format","srt","--output_dir",dir,"--verbose","False","--fp16","False"];
    await run(whisper,args,{...opts,timeout:1200000});
    const lines=parseSrt(await fs.readFile(out+".srt","utf8"));
    return lines.length?{status:"synced",automatic:true,lines}:{status:"failed"};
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
