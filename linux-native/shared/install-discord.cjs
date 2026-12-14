const fs=require("node:fs"),path=require("node:path");
const file=process.argv[2];
let code=fs.readFileSync(file,"utf8").replaceAll("\r\n","\n");
function edit(anchor,replacement){
 if(code.split(anchor).length!==2)throw Error("Discord hook: "+anchor);
 code=code.replace(anchor,()=>replacement);
}
edit('const op = this.workingBuffer.readUInt32LE(0);',`let op,parsedData;
        const decoded=require("../discord-backend.cjs").read(this.workingBuffer);
        if(decoded){
          if(decoded.oversize){this.socket?.destroy();return;}
          if(!decoded.used)break;
          this.workingBuffer=this.workingBuffer.subarray(decoded.used);
          if(!Object.hasOwn(decoded,"data"))continue;
          ({op,data:parsedData}=decoded);
        }else{
        op = this.workingBuffer.readUInt32LE(0);`);
edit('let parsedData;\n        try {\n          parsedData = JSON.parse(packetData.toString());','try {\n          parsedData = JSON.parse(packetData.toString());');
edit('switch (op) {\n          case IPC_OPCODE.FRAME:', '}\n        switch (op) {\n          case IPC_OPCODE.FRAME:');
edit('const packet = Buffer.alloc(8);\n    packet.writeUInt32LE(op, 0);',`const encoded=require("../discord-backend.cjs").pack(op,dataBuffer);
    if(encoded){this.socket?.write(encoded);return;}
    const packet = Buffer.alloc(8);
    packet.writeUInt32LE(op, 0);`);
edit('async setActivity(activity, pid) {',`async setActivity(activity, pid) {
    if(activity.youtifyPresence) return (await this.client.request("SET_ACTIVITY",{
      pid:pid??process.pid,activity:activity.youtifyPresence
    })).data;`);
edit('async function setDiscordActivity(track, playing, progressMs) {',`async function setDiscordActivity(track, playing, progressMs) {
  const presence=require("../discord-backend.cjs").activity(track,!!playing,progressMs,Date.now());
  if(presence!==undefined){
    currentActivity=presence?{youtifyPresence:presence}:null;
    if(client?.isConnected && client.user){
      const pending=currentActivity?client.user.setActivity(currentActivity):client.user.clearActivity();
      await pending.catch(()=>{});
    }
    return;
  }`);
fs.copyFileSync(path.join(__dirname,"discord-backend.cjs"),path.resolve(path.dirname(file),"../discord-backend.cjs"));
fs.writeFileSync(file,code);
