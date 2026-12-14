const assert=require("node:assert/strict"),fs=require("fs"),os=require("os"),path=require("path"),{Readable}=require("stream");
const {execFileSync}=require("child_process");
const {transcribe}=require(process.argv[2] ? path.resolve(process.argv[2]) : "../runtime/out/transcribe.cjs");
const {withMusicNotes}=require("../renderer/assets/lyrics.js");
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"lyric-fixture-"));
 try{
 const cli=path.join(dir,"test-cli");
 fs.writeFileSync(cli,`#!/bin/sh
set -eu
if [ "$1" = "--help" ]; then exit 0; fi
test -s "$1"
printf '1\\n00:00:04,300 --> 00:00:06,500\\nfirst\\n\\n2\\n00:00:10,000 --> 00:00:12,100\\nsecond\\n' > "$(dirname "$1")/voice.srt"
`,{mode:0o700});
 process.env.YOUTIFY_WHISPER=cli;
 const bytes=execFileSync("ffmpeg",["-v","error","-f","lavfi","-i","sine=frequency=440:duration=1","-f","mp3","pipe:1"]);
 const open=async()=>({status:200,headers:new Headers({"Content-Length":String(bytes.length),"Content-Type":"audio/mpeg"}),body:Readable.from([bytes])});
 const url="http://127.0.0.1:8110/stream?key=abcdefghijklmnop";
 assert.equal(transcribe("https://other.invalid",8110,open,true).status,"failed");
 let result=transcribe(url,8110,open,true);
 for(let i=0;i<100 && result.status==="scanning";i++){
 await new Promise(resolve=>setTimeout(resolve,100));
 result=transcribe(url,8110,open,false);
 }
 assert.equal(result.status,"synced");
 assert.deepEqual(withMusicNotes(result.lines,13).map(x=>x.time),[0,4.3,6.5,10]);
 console.log("Stream validation, FFmpeg conversion, fixture timestamps and instrumental gaps passed");
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
