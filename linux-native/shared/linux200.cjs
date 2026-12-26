"use strict";
const fs=require("fs"),parts=require("./linux200.json");
module.exports=function apply(bundle,html,css){
 let s=fs.readFileSync(bundle,"utf8").replaceAll("\r\n","\n");
 function edit(a,b){if(!s.includes(a))throw Error("Missing Linux UI anchor: "+a);s=s.replace(a,()=>b)}
 edit("function videoUrl(track)",parts.clip+"function videoUrl(track)");
 edit("void openExternal(videoUrl(track));","if(isCurrent)openMusicClip(track);else followMusicClip(()=>handlePlay(),track);");
 edit("void window.api.openExternal(videoUrl(current))","openMusicClip(current)");
 edit("function Library({ onOpenTrackArtist })",parts.library+"function Library({ onOpenTrackArtist })");
 edit('className: "library", children: [','className: "library", children: [jsxRuntimeExports.jsx(OfflineLibrary,{}),');
 edit("  volume: loadVolume(),",parts.volume);
 edit("function SettingsModal()",parts.louder+"function SettingsModal()");
 edit('checked: draft.allowLiveVersions','checked: draft.allowLiveVersions');
 const pos=s.lastIndexOf('jsxRuntimeExports.jsxs("label"',s.indexOf('checked: draft.allowLiveVersions'));
 if(pos<0)throw Error("settings");
 s=s.slice(0,pos)+"jsxRuntimeExports.jsx(LouderSetting,{language}),\n"+s.slice(pos);
 edit('const volume = useStore(state => state.volume);','const volume = useStore(outputVolume);');
 edit('Math.round(state.volume * 100)','widgetVolume(outputVolume(state))');
 edit('Math.round(volume * 100), frameRef.current','widgetVolume(volume), frameRef.current');
 const main=s.lastIndexOf("const volume = useStore((state) => state.volume);");
 if(main<0)throw Error("volume");
 s=s.slice(0,main)+s.slice(main).replace("const volume = useStore((state) => state.volume);","const volume = useStore(outputVolume);");
 const start=s.indexOf("    const lookupBackup=()=>alternateSearch"),stop=s.indexOf("    const full=await Promise.race(attempts)",start);
 if(start<0||stop<start)throw Error("timing");
 s=s.slice(0,start)+parts.start+s.slice(stop);
 fs.writeFileSync(bundle,s);
 fs.writeFileSync(html,fs.readFileSync(html,"utf8").replace("frame-src https://w.soundcloud.com;","frame-src https://w.soundcloud.com https://www.youtube-nocookie.com;"));
 fs.appendFileSync(css,"\n#music-clip{"+parts.css);
};
