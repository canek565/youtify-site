const fs=require("node:fs");
const file=process.argv[2];
let code=fs.readFileSync(file,"utf8").replaceAll("\r\n","\n");
function block(a,b,replacement){
  const start=code.indexOf(a),end=code.indexOf(b,start+a.length);
  if(start<0||end<0||end-start>3500)throw Error(a);
  code=code.slice(0,start)+replacement+code.slice(end);
}
block("function getConfig() {","let cachedToken = null;",`function getConfig() {
  if(cache$1) return cache$1;
  try {
    cache$1=JSON.parse(nativeStorage("--config-read",configPath(),JSON.stringify({defaults:DEFAULT_CONFIG})));
  } catch {cache$1={...DEFAULT_CONFIG};}
  return cache$1;
}
function commitConfig(patch) {
  const input={defaults:DEFAULT_CONFIG,previous:getConfig(),patch:patch??{}};
  const result=JSON.parse(nativeStorage("--config-write",configPath(),JSON.stringify(input)));
  cache$1=result.config;
  return result;
}
function setConfig(patch) {return commitConfig(patch).config;}
`);
block('desktop.ipcMain.handle("config:set"', 'desktop.ipcMain.handle("lyrics:search"',`desktop.ipcMain.handle("config:set", (_event,patch)=>{
    const {config,spotifyChanged,discordChanged}=commitConfig(patch);
    if(spotifyChanged) invalidateSpotifyToken();
    if(discordChanged){
      if(config.connectDiscordOnLaunch) void connectDiscord();
      else disconnectDiscord();
    }
    return config;
  });
  `);
block('if (parsed.pathname === "/api/catalog") {','res.writeHead(200, { "Content-Type": "application/json", ...cors });',`if (parsed.pathname === "/api/catalog") {
        void runNativeCatalog(["--deezer-catalog","site-search"],{query:parsed.searchParams.get("q")}).then(rows=>{
          `);
block('if (parsed.pathname === "/api/state") {','if (parsed.pathname !== "/stream") {',`if (parsed.pathname === "/api/state") {
        const sendState=state=>{
          res.writeHead(200,{"Content-Type":"application/json",...cors});
          res.end(JSON.stringify(state));
        };
        if(req.method==="GET"){
          try{sendState(getSyncState())}catch{res.writeHead(500,cors);res.end()}
          return;
        }
        if(req.method==="POST"){
          let body="",size=0;
          req.setEncoding("utf8");
          req.on("data",chunk=>{
            size+=Buffer.byteLength(chunk);
            if(size<=16*1024*1024) body+=chunk;
          });
          req.on("end",()=>{
            if(size>16*1024*1024){res.writeHead(413,cors);res.end();return;}
            let state,patch;
            try{
              patch=JSON.parse(body||"{}");
              if(!patch)throw Error("Invalid state");
              state=setSyncState(patch);
            }catch{res.writeHead(400,cors);res.end();return;}
            if(patch.account){
              try{upsertAccountFromSite(patch.account)}catch(error){console.error("Account sync failed:",error)}
            }
            sendState(state);
            syncListener(state);
          });
          return;
        }
      }
      `);
fs.writeFileSync(file,code);
