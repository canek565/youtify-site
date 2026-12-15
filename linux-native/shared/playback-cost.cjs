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
fs.writeFileSync(worker,s);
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
  const progress = useStore(state=>state.progress);
  ${percent}
  return ${markup};
}
${player}`);
edit('if (audio && !useStore.getState().soundCloudRecording) updatePlaybackPosition(audio.currentTime);',`const state=useStore.getState();
    if (!audio || state.soundCloudRecording) return;
    if (playbackEngine()?.audio_tick?.(state.progress,audio.currentTime,document.hidden,audio.paused || audio.seeking) ?? true)
      updatePlaybackPosition(audio.currentTime);`);
fs.writeFileSync(bundle,s);
