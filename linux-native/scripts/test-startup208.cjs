"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");
const read = file => fs.readFileSync(file,"utf8");
const renderer = read(process.argv[2]);
const backend = read(process.argv[3]);
const linux = renderer.includes("function linuxCodec()");
async function probe(mime) {
  const track = {};
  const selection = {track,token:"fixture"};
  let options;
  const api = {getYoutubeStream: async (_, value) => {
    options=value;
    throw Error("YT_LOGIN_REQUIRED");
  }};
  const document = {createElement:()=>({canPlayType:type=>mime && type.startsWith(mime)?"probably":""})};
  const source=renderer.slice(renderer.indexOf("const loginRequiredTracks="),renderer.indexOf("async function findPlayableRecording("));
  const [load,errors]=new Function("api","document","songSource",source+";return [requestPlaybackStream,loginRequiredTracks]")(api,document,()=>true);
  assert.equal(await load(selection,"example",{}),null);
  assert.equal(errors.has(track),true);
  assert.equal(errors.has({}),false);
  if(linux)assert.equal(options.audioOnlyMime,mime);
}
async function compatibleTool(){
  const args=[];
  const program=backend.slice(backend.indexOf("const legacyAudioTools="),backend.indexOf("async function getYouTubeStream("));
  const resolve=new Function("child_process","getYtdlpBinary",program+";return resolveWithYtdlp")({
    execFile(bin,flags,opts,reply){
      args.push(flags.includes("--js-runtimes"));
      if(args.length===1)reply(Error("unsupported"),"","error: no such option: --js-runtimes");
      else reply(null,'{"title":"signal"}',"");
    }
  },async()=>"fixture");
  for(let i=0;i<2;i++)assert.equal((await resolve("example",new AbortController().signal)).title,"signal");
  assert.deepEqual(args,[true,false,false]);
}
(async()=>{
  for(const mime of ["audio/mp4","audio/webm",""])await probe(mime);
  if(linux)await compatibleTool();
  console.log("Provider status, audio codec and helper compatibility OK");
})().catch(error=>{console.error(error);process.exitCode=1});
