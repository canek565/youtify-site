const fs=require("node:fs"), path=require("node:path"), assert=require("node:assert/strict");
const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"settings-"));
function run(op,input,fail=false){
  const args=op.startsWith("--sync")?[dir,path.join(dir,"sync")]:[path.join(dir,"config")];
  const r=require("node:child_process").spawnSync(path.resolve(process.argv[2]),[op,...args],{input:JSON.stringify(input),encoding:"utf8",windowsHide:true});
  assert.ifError(r.error);
  if(fail)return assert.notEqual(r.status,0);
  assert.equal(r.status,0,r.stderr);
  return JSON.parse(r.stdout);
}
try{
  const defaults={theme:{text:"white",surface:"black"},connectDiscordOnLaunch:true};
  const previous=run("--config-read",{defaults});
  const saved=run("--config-write",{defaults,previous,patch:{theme:{text:"red"},platformPreference:"spotify",connectDiscordOnLaunch:false,spotifyClientId:"demo",nick:"Ёж"}});
  assert.ok(saved.discordChanged && saved.spotifyChanged);
  assert.equal(saved.config.theme.surface,"black");
  assert.equal(saved.config.platformPreference,"auto");
  assert.deepEqual(run("--config-read",{defaults}),saved.config);
  run("--sync-write",{liked:["Ёж"]});
  run("--sync-write",{liked:42},true);
  assert.deepEqual(run("--sync-read").liked,["Ёж"]);
  fs.writeFileSync(path.join(dir,"sync"),"broken");
  run("--sync-write",{},true);
  assert.equal(fs.readFileSync(path.join(dir,"sync"),"utf8"),"broken");
  console.log("Settings and sync OK");
}finally{fs.rmSync(dir,{recursive:true,force:true})}
