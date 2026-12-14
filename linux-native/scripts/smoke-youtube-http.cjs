"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {spawnSync}=require("node:child_process");
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"youtify-youtube-"));
function mock(){
 const assert=require("node:assert/strict");
 const config=require("node:fs").readFileSync(0,"utf8");
 const field=name=>JSON.parse(config.split("\n").find(l=>l.startsWith(name+" = ")).slice(name.length+3));
 const url=new URL(field("url"));
 const mode=process.env.TEST_MODE;
 const music=["artists","albums","release","songs","page"].includes(mode);
 assert.equal(url.origin,music?"https://music.youtube.com":"https://www.youtube.com");
 const send=x=>process.stdout.write(x+"200");
 if(mode==="session")return send('{"INNERTUBE_API_KEY":"fixture","VISITOR_DATA":"sample"}');
 const row={musicResponsiveListItemRenderer:{playlistItemData:{videoId:"abcdefghijk",playlistSetVideoId:"row"},flexColumns:["Song","Artist"].map(text=>({musicResponsiveListItemFlexColumnRenderer:{text:{runs:[{text}]}}}))}};
 if(mode==="page")return send("data: '"+JSON.stringify([row])+"'");
 const body=JSON.parse(field("data-binary"));
 if(mode==="player"||mode==="direct"){
  assert.equal(body.videoId,"abcdefghijk");
  if(mode==="direct")assert.equal(body.context.client.visitorData,"sample");
  return send(JSON.stringify({videoDetails:{videoId:process.env.MISMATCH?"other":body.videoId},playabilityStatus:{status:"OK"},streamingData:{},unused:1}));
 }
 if(mode==="release")assert.equal(body.browseId,"MPREb_abcdefgh");
 else assert.equal(body.query,process.env.TEST_QUERY);
 if(mode==="videos")return send('[]');
 if(mode!=="release")assert.ok(body.params);
 send(JSON.stringify([row]));
}
try{
 fs.writeFileSync(path.join(dir,"curl"),"#!/usr/bin/env node\n("+mock.toString()+")();",{mode:0o700});
 function run(mode,bad=false){
  const query='Привет "world"\\music\n& x';
  const input={mode,query,id:"abcdefghijk",key:"fixture",visitor:"sample",release:{id:"MPREb_abcdefgh",title:"Album",artist:"Artist"}};
  const r=spawnSync(path.resolve(process.argv[2]),["--youtube-http"],{input:JSON.stringify(input),encoding:"utf8",env:{...process.env,PATH:dir+":"+process.env.PATH,TEST_QUERY:query,TEST_MODE:mode,MISMATCH:bad?"1":""}});
  assert.equal(r.status,0,r.stderr);
  return JSON.parse(r.stdout);
 }
 assert.equal(run("session").visitor,"sample");
 for(const mode of ["artists","albums","videos"])assert.deepEqual(run(mode),[],mode);
 for(const mode of ["release","page","songs"])assert.equal(run(mode)?.[0]?.youtubeId,"abcdefghijk",mode);
 for(const mode of ["direct","player"]){
   assert.equal(run(mode)?.videoDetails.videoId,"abcdefghijk");
   assert.equal(run(mode,true),null);
 }
 assert.equal(run("unknown"),null);
 console.log("YouTube native request and fallback tests passed");
}finally{fs.unlinkSync(path.join(dir,"curl"));fs.rmdirSync(dir)}
