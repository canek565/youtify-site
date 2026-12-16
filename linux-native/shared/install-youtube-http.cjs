const fs=require("node:fs");
const file=process.argv[2];
let code=fs.readFileSync(file,"utf8").replaceAll("\r\n","\n");
function edit(before,after,n=1){
 if(code.split(before).length!==n+1)throw Error("Network hook: "+before);
 code=code.replaceAll(before,()=>after);
}
function after(anchor,body){edit(anchor,anchor+"\n  "+body)}
edit("function runNativeCatalog(args, value) {",`async function youtubeRequest(mode,options={},signal) {
  signal?.throwIfAborted();
  const work = runNativeCatalog(["--youtube-http"],{...options,mode}).catch(()=>null);
  if (!signal) return work;
  let cancel;
  const abort = new Promise((_,reject)=>{
    cancel=()=>reject(signal.reason);
    signal.addEventListener("abort",cancel,{once:true});
  });
  try { return await Promise.race([work,abort]); }
  finally { signal.removeEventListener("abort",cancel); }
}
function runNativeCatalog(args, value) {`);
if(code.includes("const playerSession = require(")){
 edit('const playerSession = require("../player-session.cjs")(fetch, directPlayerUserAgent);',`const oldSession = require("../player-session.cjs")(fetch,directPlayerUserAgent);
let sessionEntry;
function playerSession(){
  if(sessionEntry && Date.now()<sessionEntry.expires) return sessionEntry;
  const shared=youtubeRequest("session").then(async result=>{
    if(result) return result;
    const legacy=oldSession();
    return {key:await legacy.key,visitor:await legacy.visitor};
  });
  const entry=sessionEntry={expires:Infinity,key:shared.then(x=>x.key),visitor:shared.then(x=>x.visitor)};
  shared.then(x=>entry.expires=Date.now()+(x.visitor?1800000:3000));
  return entry;
}`);
}else{
 after("async function loadApiKey() {",`const session = await youtubeRequest("session");
  if (session) { youtubeVisitorData=session.visitor; return apiKey=session.key; }`);
}
const artist='const items = await searchMusicCatalogItems(query.trim(), "EgWKAQIgAWoMEA4QChADEAQQCRAF");';
edit(artist,`const native = await youtubeRequest("artists",{query:query.trim()});
  if (native) return native;
  `+artist);
const albums='const items = await searchMusicCatalogItems(phrase, "EgWKAQIYAWoMEA4QChADEAQQCRAF");';
edit(albums,`const native = await youtubeRequest("albums",{query:phrase,phrase:phrase.normalize("NFKC")});
  if (native) return native;
  `+albums);
after("async function searchYouTubeMusic(query, songsOnly = false) {",`const native = await youtubeRequest(songsOnly ? "songs" : "page",{query});
  if (native) return native;`);
const browse='const response = await fetch("https://music.youtube.com/youtubei/v1/browse?prettyPrint=false", {';
edit(browse,`const native = await youtubeRequest("release",{release});
  if (native) return native;
  `+browse);
after("const initialKey = apiKey || FALLBACK_KEY;",`const native = await youtubeRequest("videos",{query,key:initialKey});
  if (native) return native;`);
const direct='const response = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {';
const visitor=code.includes("const visitorData = await getDirectVisitor()")?"visitorData":"youtubeVisitorData";
edit(direct,`const directData = await youtubeRequest("direct",{id,visitor:`+visitor+`},timeout);
  const response = directData ? null : await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {`);
edit('if (!response.ok) throw new Error("Direct audio response unavailable");','if (!directData && !response.ok) throw new Error("Direct audio response unavailable");');
edit('playerAudioFormats(await response.json(), id, verify)','playerAudioFormats(directData || await response.json(), id, verify)');
edit('const requestPlayer = key => requestJson(', 'const requestPlayer = async key => (await youtubeRequest("player",{id,key},signal)) || requestJson(');
edit('const audio = await openLegacyAudioResponse(target, range, signal);','const audio = await openNodeAudioResponse(target, range, signal);',2);
function apply(code){
const begin='async function resolveDirectPlayerStream(id, verify, signal) {';
if(!code.includes(begin)||!code.includes('const directData = await youtubeRequest('))throw Error('missing direct');
return code.replace(begin,begin+`
  return require("../audio-format.cjs").raceDirectAudio(
    (native, active) => attemptDirectAudio(id, verify, active, native),
    signal, url => forgetStream(new URL(url).searchParams.get("key")));
}
async function attemptDirectAudio(id, verify, signal, native) {`).replace('const directData = await youtubeRequest(', 'const directData = native && await youtubeRequest(').replace('const response = directData ? null : await fetch(', 'if (native && !directData) throw Error("Native player unavailable");\n  const response = directData ? null : await fetch(');
}
edit("    target.prepared = { response, timer };", `    target.prepared = { response, timer };
    // The provider may reset the socket before the player claims this response.
    // Leave the registered URL usable for a fresh request in that case.
    response.once("error", () => {
      if (target.prepared?.response === response) detachPreparedAudio(target)?.destroy();
    });`);
fs.writeFileSync(file,apply(code));
