(async () => {
  const cases=Array.from({length:5},(_,n)=>["Fixture","Pulse "+n,4]);
  const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
  const report = ms => window.api.audioTiming("unavailable",ms);
  const wait = async fn => {
    for(let i=0;i<100;i++){ const value=fn(); if(value)return value; await sleep(60); }
    throw Error("missing control");
  };
  try {
    const i=Number(sessionStorage.getItem("auditIndex")||0);
    if (i===cases.length) return report(999999);
    if (sessionStorage.getItem("auditReady")!==String(i)){
      const [artist,title,seconds]=cases[i];
      const track={id:"audit:"+i,title,artist,platform:"deezer",durationMs:seconds*1000};
      const canvas=document.createElement("canvas");canvas.width=canvas.height=600;
      const c=canvas.getContext("2d");c.fillStyle="#ffaa00";c.fillRect(0,0,600,600);
      localStorage.setItem("youtify-onboarding-v1","1");
      localStorage.setItem("youtify-volume","0");
      localStorage.setItem("youtify-active-profile","audio-audit");
      localStorage.setItem("youtify-profiles",JSON.stringify([{id:"audio-audit",name:"Audit",likedTracks:[],recentTracks:[]}]));
      localStorage.setItem("youtify-playlists:audio-audit",JSON.stringify([{id:"audit",name:"Playback audit fixture",cover:canvas.toDataURL(),tracks:[track]}]));
      sessionStorage.setItem("auditReady",String(i));
      location.reload(); return;
    }
    const find = fn => [...document.querySelectorAll("button")].find(b=>fn(b.textContent.trim()));
    (await wait(()=>find(t=>t.includes("Playback audit fixture")))).click();
    const button=await wait(()=>find(t=>/^(Play|Слушать)$/.test(t)));
    if(window.__youtifyTestAudio==="audit"){
      const img=await wait(()=>document.querySelector("img.playlist-cover.large"));
      await img.decode();
      const rect=img.getBoundingClientRect();
      const ctx=document.createElement("canvas").getContext("2d");
      ctx.drawImage(img,0,0);
      if(rect.width<150||rect.height<150||ctx.getImageData(0,0,1,1).data[0]!==255||getComputedStyle(img).opacity==="0") throw Error("cover");
      await report(800000+i);
    }
    await sleep(300);
    const audio=document.querySelector("audio");
    let elapsed=0;
    audio.addEventListener("playing",()=>{elapsed=Math.round(performance.now()-start);},{once:true});
    const start=performance.now();
    button.click();
    while(performance.now()-start<15000 && !(elapsed && !audio.paused && audio.currentTime>0.2)) await sleep(40);
    await report((i+1)*100000+(elapsed && audio.currentTime>0.2 ? elapsed:99999));
    audio.pause();
    sessionStorage.setItem("auditIndex",String(i+1));
    location.reload();
  } catch(e){console.error(e);await report(999998);}
})();
