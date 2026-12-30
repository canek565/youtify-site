"use strict";
const fs=require("node:fs/promises"),path=require("node:path"),os=require("node:os");
const run=require("node:util").promisify(require("node:child_process").execFile);
const {playbackStream,savePlaybackSource}=require("./mp3-download.cjs");
const jobs=new Map();
// Leave headroom for the audio process and the desktop even on small machines.
function lowMemory(){
  const mb=1024*1024;
  return os.freemem()<Math.min(1536*mb,Math.max(768*mb,os.totalmem()/10));
}
function watchPressure(controller){
  const timer=setInterval(()=>{if(lowMemory())controller.abort()},1500);
  timer.unref();
  return ()=>clearInterval(timer);
}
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
  if(start==="cancel-auto"){
    for(const prefix of ["anchor:","words:"])jobs.get(prefix+stream.searchParams.get("key"))?.controller?.abort();
    return {status:"cancelled"};
  }
  const full=start==="words"||start==="words-poll";
  const anchor=full||start==="anchor"||start==="anchor-poll";
  const id=(full?"words:":anchor?"anchor:":"")+stream.searchParams.get("key");
  if(jobs.has(id))return jobs.get(id);
  if(!start || start==="words-poll" || start==="anchor-poll" || [...jobs.values()].some(j=>j.status==="scanning"))return {status:"busy"};
  if(lowMemory())return {status:"unavailable"};
  const controller=new AbortController();
  const job={status:"scanning"};
  Object.defineProperty(job,"controller",{value:controller});
  jobs.set(id,job);
  const stopWatching=anchor?watchPressure(controller):null;
  (anchor?firstWords(stream,open,full,controller.signal):recognize(stream,open)).catch(()=>({status:"failed"})).then(result=>{
    stopWatching?.();
    if(controller.signal.aborted){jobs.delete(id);return}
    // At most four complete songs (intro + full pass) in the recognition cache.
    while(jobs.size>8){const oldest=jobs.keys().next().value;clearTimeout(jobs.get(oldest).expiry);jobs.delete(oldest)}
    jobs.set(id,result);
    const expiry=setTimeout(()=>jobs.delete(id),result.status==="synced"||result.status==="words"?1800000:5000).unref();
    Object.defineProperty(result,"expiry",{value:expiry});
  });
  return job;
}
module.exports={transcribe,parseSrt};

async function firstWords(stream,open,full,signal){
  const folder=path.join(os.homedir(),".cache","youtify","voice");
  const useLocal=!process.env.YOUTIFY_WHISPER_MODEL&&!process.env.YOUTIFY_WHISPER&&
    (await fs.stat(path.join(folder,"tiny.bin")).catch(()=>null))?.isFile();
  const model=useLocal?path.join(folder,"tiny.bin"):process.env.YOUTIFY_WHISPER_MODEL;
  const vad=useLocal?path.join(folder,"vad.bin"):process.env.YOUTIFY_WHISPER_VAD;
  const bin=name=>path.join(folder,name+(process.platform==="win32"?".exe":""));
  const cache=process.env.XDG_CACHE_HOME||path.join(os.homedir(),".cache");
  const local=model||path.join(cache,"whisper","base.pt");
  if(!(await fs.stat(local).catch(()=>null))?.isFile())return {status:"tools"};
  if(!useLocal){
    const check=await native(["check"],45000);
    if(check.status!=="ready")return check;
  }
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),"youtify-lyrics-"));
  const voice=path.join(dir,"voice");
  try{
    signal.throwIfAborted();
    const file=path.join(dir,"source");
    const limit=full?25165824:4194304;
    const response=await fetch(stream,{redirect:"error",headers:{Range:"bytes=0-"+(limit-1)},signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])});
    if(!response.ok)throw Error("audio "+response.status);
    const handle=await fs.open(file,"wx");
    let left=limit;
    try{
      for await(const chunk of response.body){
        const data=chunk.subarray(0,left);
        await handle.writeFile(data);
        left-=data.length;
        if(!left)break;
      }
    }finally{await handle.close();}
    signal.throwIfAborted();
    if(lowMemory())return {status:"unavailable"};
    await run(useLocal?bin("ffmpeg"):process.env.YOUTIFY_FFMPEG||"ffmpeg",["-nostdin","-n","-v","error","-threads","1","-filter_threads","1","-protocol_whitelist","file","-format_whitelist","mov,matroska,webm,mp3,aac,ogg,mov,mp4,m4a,3gp,3g2,mj2","-i",file,"-t",full?"720":"75","-af","highpass=f=65,lowpass=f=7600","-vn","-ar","16000","-ac","1","-c:a","pcm_s16le",voice+".wav"],{...opts,signal,timeout:30000});
    const cli=useLocal?bin("whisper-cli"):process.env.YOUTIFY_WHISPER||(model?"whisper-cli":"whisper");
    const args=model?["-m",local,"-l","auto","-t","2","-osrt","-ml","1","-sow","-of",voice,"-f",voice+".wav"]:
      [voice+".wav","--device","cpu","--model",local,"--task","transcribe","--word_timestamps","True","--output_format","json","--output_dir",dir,"--verbose","False","--fp16","False","--threads","2"];
    if(useLocal)args.push("-ng","-bs","1","-bo","1");
    const withoutVad=args.slice();
    if(model&&vad)args.push("--vad","-vm",vad,"-vt","0.10");
    if(lowMemory())return {status:"unavailable"};
    await run(cli,args,{...opts,signal,timeout:full?720000:180000});
    const out=voice+(model?".srt":".json");
    if((await fs.stat(out)).size>4194304)return {status:"failed"};
    const text=await fs.readFile(out,"utf8");
    let lines=model?parseSrt(text):JSON.parse(text).segments.flatMap(s=>(s.words||[]).filter(w=>w.probability>=0.35).map(w=>({time:w.start,end:w.end,text:w.word})));
    // Retry sparse speech without the voice detector. Keep usable original
    // timestamps when the retry produces silence or fewer valid words.
    const valid=rows=>rows.filter(w=>Number.isFinite(w.time)&&w.time>=0&&
      typeof w.text==="string"&&/[\p{L}\p{N}]/u.test(w.text)&&
      !/^\s*[[(](?:music|applause|silence|instrumental|музыка)[\])]\s*$/iu.test(w.text));
    lines=valid(lines);
    if(!signal.aborted&&!lowMemory()&&model&&vad&&lines.length<3){
      try{
      await run(cli,withoutVad,{...opts,signal,timeout:full?720000:180000});
      if((await fs.stat(out)).size>4194304)return {status:"failed"};
      const retry=valid(parseSrt(await fs.readFile(out,"utf8")));
      // A zero timestamp without voice detection often denotes leading silence.
      if(retry[0]?.time>0 && retry.length>lines.length)lines=retry;
      }catch{ /* Original detections are still usable. */ }
    }
    return {status:"words",lines:lines.slice(0,full?4000:250)};
  }finally{await fs.rm(dir,{recursive:true,force:true});}
}
