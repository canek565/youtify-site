"use strict";
const fs=require("fs");
module.exports=function startup(bundle, backend, linux=true){
 for(const file of [bundle,backend]){
  let s=fs.readFileSync(file,"utf8").replaceAll("\r\n","\n");
  function edit(a,b){
    if(!s.includes(a))throw Error("startup anchor "+a);
    s=s.replace(a,()=>b);
  }
  if(file===bundle){
    // Acknowledged play may buffer before progress. Avoid restarting it on the first poll.
    edit("let lastPlay = -Infinity, lastPosition = 0;", "let lastPlay = -Infinity, lastPosition = 0, acknowledged = false;");
    edit("lastPlay = performance.now();","acknowledged=false;lastPlay = performance.now();");
    edit('if (method === "play" && !useStore.getState().playing)', 'if(method==="play"||method==="pause")acknowledged=method==="play";\n      if (method === "play" && !useStore.getState().playing)');
    edit("if(action===2 || (action==null && ready && now-lastPlay>=950)) requestPlay();","if((!acknowledged || now-lastPlay>=2100) && (action===2 || (action==null && ready && now-lastPlay>=950))) requestPlay();");
    edit("function requestPlaybackStream(selection, id, options) {", "const loginRequiredTracks=new WeakSet();\nfunction requestPlaybackStream(selection, id, options) {");
    edit("const selection = { key: requestKey, token: crypto.randomUUID(), cancelled: false };","loginRequiredTracks.delete(track);\n  const selection = { track, key: requestKey, token: crypto.randomUUID(), cancelled: false };");
    edit("return api.getYoutubeStream(id, selection ? { ...options, playbackToken: selection.token } : options);",`return api.getYoutubeStream(id, selection ? { ...options, playbackToken: selection.token } : options).catch(error=>{
    if(String(error?.message||error).includes("YT_LOGIN_REQUIRED")){
      if(selection?.track && !selection.cancelled)loginRequiredTracks.add(selection.track);
      return null;
    }
    throw error;
  });`);
    if(linux) edit('const loginRequiredTracks=new WeakSet();',`const loginRequiredTracks=new WeakSet();
let linuxAudioOnly;
function linuxCodec(){
  if(linuxAudioOnly!==undefined)return linuxAudioOnly;
  const audio=document.createElement("audio");
  const opus=!!audio.canPlayType('audio/webm; codecs="opus"');
  const aac=!!audio.canPlayType('audio/mp4; codecs="mp4a.40.2"');
  return linuxAudioOnly=opus===aac?"":opus?"audio/webm":"audio/mp4";
}`);
    if(linux)edit('{ ...options, playbackToken: selection.token }','{ ...options, playbackToken: selection.token, audioOnlyMime:linuxCodec() }');
    edit('toast: translateSource(get().language, "Не удалось найти точную запись этого трека")',`toast: loginRequiredTracks.has(track) ? ({
        ru:"YouTube требует входа. Выберите другой источник.",uk:"YouTube вимагає входу. Виберіть інше джерело.",
        pl:"YouTube wymaga zalogowania. Wybierz inne źródło.",de:"YouTube erfordert eine Anmeldung. Andere Quelle wählen.",
        es:"YouTube requiere iniciar sesión. Elige otra fuente.",fr:"YouTube exige une connexion. Choisissez une autre source.",
        it:"YouTube richiede l’accesso. Scegli un’altra fonte."
      }[get().language]||"YouTube requires sign-in. Choose a different source.") : translateSource(get().language, "Не удалось найти точную запись этого трека")`);
  }else{
    edit("const sourceSignal = signal ? AbortSignal.any([signal, extraction.signal]) : extraction.signal;","const sourceSignal = signal ? AbortSignal.any([signal, extraction.signal]) : extraction.signal;\n  let loginRequired=false;");
    edit('if (data?.playabilityStatus?.status !== "OK") {','if (data?.playabilityStatus?.status !== "OK") {\n      if(data?.playabilityStatus?.status==="LOGIN_REQUIRED")onLoginRequired?.();');
    const tail='  } catch {\n    return null;\n  } finally {\n    clearTimeout('+(linux?'fallbackTimer':'timer')+');\n    clearTimeout(workerTimer);';
    edit(tail,tail.replace('return null;', 'if(loginRequired && !signal?.aborted && options?.playbackToken)throw Error("YT_LOGIN_REQUIRED");\n    return null;'));
    if(linux){
      edit('const checkStream = (url, budget) => verifyPlayableStream(url, budget, signal);',`const checkStream = (url, budget) => verifyPlayableStream(url, budget, signal);
  const onlyMime=["audio/webm","audio/mp4"].includes(options.audioOnlyMime)?options.audioOnlyMime:"";
  const compatible=formats=>onlyMime?formats.filter(f=>f.mimeType?.split(";")[0]===onlyMime):formats;`);
      edit('resolveDirectPlayerStream(id, verify, sourceSignal);','resolveDirectPlayerStream(id, verify, sourceSignal, compatible);');
      edit('function resolveDirectPlayerStream(id, verify, signal) {','function resolveDirectPlayerStream(id, verify, signal, compatible) {');
      edit('attemptDirectAudio(id, verify, active, native)','attemptDirectAudio(id, verify, active, native, compatible)');
      edit('function attemptDirectAudio(id, verify, signal, native) {','function attemptDirectAudio(id, verify, signal, native, compatible) {');
      edit('const formats = playerAudioFormats(directData || await response.json(), id, verify);','const formats = compatible(playerAudioFormats(directData || await response.json(), id, verify));');
      edit('return await firstResponsiveFormat(selectAudioFormats(playable, "audio/webm"),','return await firstResponsiveFormat(selectAudioFormats(compatible(playable), "audio/webm"),');
      edit('signal, url => forgetStream(new URL(url).searchParams.get("key")));','signal, url => forgetStream(new URL(url).searchParams.get("key")), 35);');
      edit('const preferNode = Boolean(range && !range.startsWith("bytes=0-"));','const preferNode = requireAudioBytes || Boolean(range && !range.startsWith("bytes=0-"));');
      edit('resolve(true), audioTransportHedge(range)','resolve(true), requireAudioBytes ? 30 : audioTransportHedge(range)');
      edit('async function resolvePlayerStream(id, verify, signal) {','async function resolvePlayerStream(id, verify, signal, onLoginRequired, compatible) {');
      edit('const player = resolvePlayerStream(id, verify, sourceSignal);','const player = resolvePlayerStream(id, verify, sourceSignal,()=>{loginRequired=true},compatible);');
      edit('async function resolveWithYtdlp(id, signal) {','const legacyAudioTools=new Set();\nconst reloadRequested=Symbol("reload");\nasync function resolveWithYtdlp(id, signal, compatibility=false) {');
      edit('"--ignore-config", "--js-runtimes", `node:${node}`,','"--ignore-config", ...(compatibility||legacyAudioTools.has(binary)?[]:["--js-runtimes", `node:${node}`]),');
      edit('const detail = stderr.trim() || error.message;\n          console.error("yt-dlp failed:", detail);',`const detail = stderr.trim() || error.message;
          if(!compatibility && args.includes("--js-runtimes") && /no such option:\\s*--js-runtimes/i.test(detail)){
            legacyAudioTools.add(binary);
            return resolve(resolveWithYtdlp(id,signal,true));
          }
          if(/ERROR: \\[youtube\\].*The page needs to be reloaded/i.test(detail))return resolve(reloadRequested);
          console.error("yt-dlp failed:", detail);`);
      edit('return resolveWithYtdlp(id, sourceSignal).then(prepareExtractedAudio).then(url => checkStream(url));',`const previous=playerSession();
    return resolveWithYtdlp(id, sourceSignal).then(metadata=>{
      sourceSignal.throwIfAborted();
      if(metadata!==reloadRequested)return checkStream(prepareExtractedAudio(metadata));
      if(loginRequired || concert)throw Error("Source unavailable");
      // Only refresh an expired page once, sharing the refresh with concurrent requests.
      if(sessionEntry===previous)sessionEntry=null;
      recordPlayback("YouTube requested a page refresh");
      return resolveDirectPlayerStream(id,verify,sourceSignal,compatible);
    });`);
    }else{
      edit('async function resolvePlayerStream(id, verify, signal, pooled=false)','async function resolvePlayerStream(id, verify, signal, pooled=false, onLoginRequired)');
      edit('resolvePlayerStream(id, verify, sourceSignal,true)','resolvePlayerStream(id, verify, sourceSignal,true,()=>{loginRequired=true})');
      edit('recoveryTimer=setTimeout(resolve,950);','recoveryTimer=setTimeout(resolve,500);');
    }
  }
  fs.writeFileSync(file,s);
 }
};
