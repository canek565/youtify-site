"use strict";
(() => {
 const params=new URLSearchParams(location.hash.slice(1));
 const id=params.get("id");
 if(parent===window||!/^[-_a-zA-Z0-9]{11}$/.test(id||""))return;
 const start=Math.max(0,Math.min(86400,Number.parseInt(params.get("start"),10)||0));
 const yt="https://www.youtube-nocookie.com";
 const player=document.createElement("iframe");
 player.allow="autoplay; encrypted-media; fullscreen; picture-in-picture";
 player.referrerPolicy="strict-origin-when-cross-origin";
 player.title="YouTube";
 const send=data=>player.contentWindow.postMessage(JSON.stringify(data),yt);
 const events=new Set(["onReady","onApiChange","onError","onStateChange","infoDelivery","initialDelivery"]);
 const commands=new Set(["playVideo","pauseVideo","mute","unMute","setVolume","seekTo","addEventListener"]);
 addEventListener("message",e=>{
   if(typeof e.data!=="string"||e.data.length>262144)return;
   let data;try{data=JSON.parse(e.data)}catch{return}
   if(e.source===player.contentWindow&&e.origin===yt&&events.has(data?.event)){
     parent.postMessage(e.data,"*");
   }else if(e.source===parent&&e.origin==="tauri://localhost"&&
     (data?.event==="listening"||data?.event==="command"&&(commands.has(data.func)||data.func==="unloadModule"&&data.args?.[0]==="captions"||data.func==="setOption"&&data.args?.[0]==="captions"&&data.args?.[1]==="track"))){
     send(data);
   }
 });
 player.onload=()=>{
   send({event:"listening",id:"clip"});
   for(const name of ["onReady","onApiChange","onStateChange","onError"])send({event:"command",func:"addEventListener",args:[name]});
 };
 player.src=yt+"/embed/"+id+"?enablejsapi=1&autoplay=1&controls=0&disablekb=1&cc_load_policy=0&iv_load_policy=3&playsinline=1&rel=0&origin="+encodeURIComponent(location.origin)+"&start="+start;
 document.body.append(player);
})();
