const fs=require("node:fs");
const [bundle,worker]=process.argv.slice(2);
let s=fs.readFileSync(worker,"utf8");
function edit(a,b){
 if(s.split(a).length!==2)throw Error(a);
 s=s.replace(a,()=>b);
}
edit("let idle;",'let idle, lastUse=0;\n  const policy=require("./track-engine.cjs");');
edit("idle=setTimeout",`const now=Date.now();
          const ttl=policy.extractor_retention(idleMs===5000,!!value,now-lastUse<3000);
          lastUse=now;
          idle=setTimeout`);
edit("},idleMs);","},ttl);");
function upgradeWorker(s){
  if(!s.includes('return { extract };')||!s.includes('setTimeout(abort, 2500)'))throw Error('worker layout');
  return s.replace('return { extract };',`// Only import the extractor here. No recording ID or network request until extract().
  function standby() {
    if (child) return;
    boot();
    const worker = child;
    idle = setTimeout(() => {
      if (child !== worker || pending) return;
      child = undefined;
      ready = false;
      worker.kill();
    }, 60000);
    idle.unref();
  }
  return { extract, standby };`).replace('const ttl=policy.extractor_retention','const ttl=idleMs !== 5000 && value ? 60000 : policy.extractor_retention')
  .replace('setTimeout(abort, 2500)','setTimeout(abort, 4200)')
  .replace('// Start on demand.', 'if (fs.existsSync(modulePath)) slots[0].standby();');
}
fs.writeFileSync(worker,upgradeWorker(s));
s=fs.readFileSync(bundle,"utf8");
const start=s.indexOf('jsxRuntimeExports.jsxs("div", { className: "progress-row"');
const end=s.indexOf('\n    ] }),',start);
if(start<0||end<0||end-start>1600)throw Error("progress markup");
const markup=s.slice(start,end);
edit(markup,'jsxRuntimeExports.jsx(PlaybackClock,{duration,seek})');
edit('const progress = useStore((state) => state.progress);','const progress = useStore(state => lyricsOpen ? state.progress : 0);');
const percent='const percent = duration > 0 ? Math.min(progress / duration * 100, 100) : 0;';
edit(percent,'');
const player='function Player({ audioRef, onTogglePlay, onArtistClick }) {';
edit(player,`function PlaybackClock({duration,seek}){
  const root=reactExports.useRef(null);
  reactExports.useLayoutEffect(()=>{
    const box=root.current, label=box.firstElementChild, slider=box.querySelector("input");
    let last=-1;
    function update(){
      const now=useStore.getState().progress;
      if(now===last)return;
      const engine=playbackEngine();
      const mask=engine?.clock_changes?.(last,now,document.hidden)??(document.hidden?0:3);
      if(!mask)return;
      if(mask&1)label.textContent=formatTime(now);
      if(mask&2){
        slider.value=String(Math.min(now,duration||0));
        const pct=engine?.clock_percent?.(now,duration)??(duration>0?Math.min(100,now/duration*100):0);
        slider.style.setProperty("--fill",pct+"%");
      }
      last=now;
    }
    const unsubscribe=useStore.subscribe(update);
    document.addEventListener("visibilitychange",update);
    update();
    return ()=>{unsubscribe();document.removeEventListener("visibilitychange",update);};
  },[duration]);
  return jsxRuntimeExports.jsxs("div",{ref:root,className:"progress-row",children:[
    jsxRuntimeExports.jsx("span",{}),
    jsxRuntimeExports.jsx("div",{className:"range-wrap",children:jsxRuntimeExports.jsx("input",{
      className:"range progress-range",type:"range",min:0,max:duration||0,step:0.1,
      onChange:event=>seek(Number(event.target.value))
    })}),
    jsxRuntimeExports.jsx("span",{children:formatTime(duration)})
  ]});
}
${player}`);
edit('if (audio && !useStore.getState().soundCloudRecording) updatePlaybackPosition(audio.currentTime);',`const state=useStore.getState();
    if (!audio || state.soundCloudRecording) return;
    if (playbackEngine()?.audio_tick?.(state.progress,audio.currentTime,document.hidden,audio.paused || audio.seeking) ?? true)
      updatePlaybackPosition(audio.currentTime);`);
fs.writeFileSync(bundle,s);

require("node:child_process").execFileSync(process.execPath,[require("node:path").join(__dirname,"grid-window.cjs"),bundle]);
