"use strict";
const fs=require("fs"),path=require("path");
const [backend,bridge,bundle]=process.argv.slice(2);
const dir=path.dirname(path.dirname(backend));
function edit(file,a,b){
 const text=fs.readFileSync(file,"utf8");
 if(text.split(a).length!==2)throw Error(a);
 fs.writeFileSync(file,text.replace(a,()=>b));
}
fs.copyFileSync(path.join(__dirname,"transcribe.cjs"),path.join(dir,"transcribe.cjs"));
edit(path.join(dir,"mp3-download.cjs"),"module.exports = { exportMp3 };","module.exports = { exportMp3, playbackStream, savePlaybackSource };");
const handler=fs.readFileSync(backend,"utf8").split("\n").find(line=>line.includes('handle("audio:export-mp3"')).trimEnd();
edit(backend,handler,handler+"\n"+handler.replace('audio:export-mp3','lyrics:transcribe').replace('mp3-download.cjs','transcribe.cjs').replace('exportMp3(desktop.dialog, options,','transcribe(options?.stream,').replace('}; }));','}; }, options?.start));'));
const apiLine=fs.readFileSync(bridge,"utf8").split("\n").find(line=>line.includes('searchLyrics: parameters')).trimEnd();
edit(bridge,apiLine,apiLine+"\n"+apiLine.replace("searchLyrics:","transcribeLyrics:").replace("lyrics:search","lyrics:transcribe"));
edit(bundle,"React: reactExports, JSX: jsxRuntimeExports, track: current, progress, seek, display: lyricsDisplay, tr","React: reactExports, JSX: jsxRuntimeExports, track: current, progress, seek, display: lyricsDisplay, tr, language: useStore.getState().language, stream: activeDownloadSource?.url");
