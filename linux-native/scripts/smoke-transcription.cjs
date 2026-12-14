const assert=require("node:assert/strict"),fs=require("fs"),os=require("os"),path=require("path"),{Readable}=require("stream");
const {execFileSync}=require("child_process");
const {transcribe,parseSrt}=require(process.argv[2] ? path.resolve(process.argv[2]) : "../runtime/out/transcribe.cjs");
const {withMusicNotes}=require("../renderer/assets/lyrics.js");
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"lyric-fixture-"));
 try{
 assert.deepEqual(parseSrt("\uFEFF1\r\n00:00:02,150 --> 00:00:04.300\r\nПервая\r\nстрока\r\n  \r\n2\r\n00:00:01,700 --> 00:00:02,000\r\nold\r\n\r\n00:00:05.000 --> 00:00:06.000\r\n[Music]\r\n\r\n00:66:03.000 --> 00:66:04.000\r\ninvalid"),[{time:2.15,end:4.3,text:"Первая строка"}]);
 assert.deepEqual(parseSrt("00:00:03.000 --> 00:00:01.000\nline"),[{time:3,text:"line"}]);
 const cli=process.argv[3]||path.join(dir,"test-cli");
 if (!process.argv[3])
 fs.writeFileSync(cli,`#!/bin/sh
set -eu
if [ "$1" = "--help" ]; then exit 0; fi
if [ "$1" = "-m" ]; then test -f "$2"; shift 8; fi
test -s "$1"
printf '1\\n00:00:04,300 --> 00:00:06,500\\nfirst\\n\\n2\\n00:00:10,000 --> 00:00:12,100\\nsecond\\n' > "$(dirname "$1")/voice.srt"
`,{mode:0o700});
 process.env.YOUTIFY_WHISPER=cli;
 delete process.env.YOUTIFY_WHISPER_MODEL;
 const bytes=execFileSync(process.env.YOUTIFY_FFMPEG||"ffmpeg",["-v","error","-f","lavfi","-i","sine=frequency=440:duration=1","-f","mp3","pipe:1"]);
 const open=async()=>({status:200,headers:new Headers({"Content-Length":String(bytes.length),"Content-Type":"audio/mpeg"}),body:Readable.from([bytes])});
 const url="http://127.0.0.1:8110/stream?key=abcdefghijklmnop";
 assert.equal(transcribe("https://other.invalid",8110,open,true).status,"failed");
 let result=transcribe(url,8110,open,true);
 assert.equal(transcribe(url+"2",8110,open,true).status,"busy");
 for(let i=0;i<100 && result.status==="scanning";i++){
 await new Promise(resolve=>setTimeout(resolve,100));
 result=transcribe(url,8110,open,false);
 }
 assert.equal(result.status,"synced");
 assert.equal(result.automatic,true);
 assert.deepEqual(withMusicNotes(result.lines,13).map(x=>x.time),[0,4.3,6.5,10]);
 async function check(key,source){
   let state=transcribe(key,8110,source,true);
   for(let i=0;i<100 && state.status==="scanning";i++){
     await new Promise(resolve=>setTimeout(resolve,100));
     state=transcribe(key,8110,source,false);
   }
   return state;
 }
 process.env.YOUTIFY_WHISPER_MODEL=path.join(dir,"test model.bin");
 let fetched=false;
 assert.equal((await check(url+"2",async()=>{fetched=true;})).status,"tools");
 assert.equal(fetched,false);
 fs.writeFileSync(process.env.YOUTIFY_WHISPER_MODEL,"fixture");
 assert.deepEqual(await check(url+"3",open),result);
 console.log("Stream validation, FFmpeg conversion, fixture timestamps and instrumental gaps passed");
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
