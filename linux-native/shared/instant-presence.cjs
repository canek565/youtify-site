const fs=require('fs'),file=process.argv[2];
let t=fs.readFileSync(file,'utf8').replaceAll('\r\n','\n');
function edit(a,b){if(!t.includes(a))throw Error(String(a));t=t.replace(a,()=>b)}
edit('  const lastDiscordSync = reactExports.useRef(0);','');
edit(`  reactExports.useEffect(() => {
    void window.api.discordActivity(current, playing, useStore.getState().progress * 1e3);
  }, [current, playing]);`,'');
edit(`    if (current && playing && Date.now() - lastDiscordSync.current > 5e3) {
      lastDiscordSync.current = Date.now();
      void window.api.discordActivity(current, true, seconds * 1e3);
    }`,'');
edit(`        onPause: (event) => {
          if (event.currentTarget !== audioRef.current) return;
          void window.api.discordActivity(null, false, 0);
        },`,'');
t=t.replaceAll('void api.discordActivity(null, false, 0);','');
edit('function App() {',`// Subscribe before React so a slow grid render cannot delay media or RPC.
let preparedAudioSource;
useStore.subscribe((next,old)=>{
  const source=next.currentSource;
  if(source!==old.currentSource && source?.url && next.playing && !next.preservePosition && !source.resumeAt){
    const audio=document.querySelector('audio[data-active="true"]');
    if(audio){
      audio.src=source.url;
      preparedAudioSource=source;
      void audio.play().catch(()=>{});
    }
  }
  const changed=next.current!==old.current || next.config?.connectDiscordOnLaunch!==old.config?.connectDiscordOnLaunch;
  if(!changed && next.playing===old.playing && next.progress===old.progress)return;
  const active=!!(next.current && next.playing && next.config?.connectDiscordOnLaunch);
  const ms=Math.max(0,next.progress*1000||0);
  const action=playbackEngine()?.presence_update(active,changed,performance.now(),ms)
    ?? (changed || next.playing!==old.playing ? active?1:2 : 0);
  if(action)void window.api.discordActivity(action===1?next.current:null,action===1,ms).catch(()=>{});
});
function App() {`);
edit('    audio.src = currentSource.url;',`    if(preparedAudioSource!==currentSource || audio.getAttribute("src")!==currentSource.url) audio.src = currentSource.url;
    preparedAudioSource=null;`);
edit('      void get().loadRecommendations();\n      playsSinceMix++;\n      if (playsSinceMix >= 3) void get().refreshHomeMix();',`      playsSinceMix++;
      window.setTimeout(()=>{
        if(get().currentSource?.requestId!==requestId)return;
        void get().loadRecommendations();
        if(playsSinceMix>=3)void get().refreshHomeMix();
      },750);`);
fs.writeFileSync(file,t);
