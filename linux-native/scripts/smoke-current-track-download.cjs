"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { once } = require("node:events");
const { exportMp3 } = require(path.resolve(process.argv[2]));
const bytes = Buffer.from("test mp3 stream");
(async () => {
  const server = http.createServer((request, response) => {
    if (request.url !== "/stream?key=test-audio-0001") return response.writeHead(404).end();
    response.writeHead(200, { "Content-Type": "audio/mpeg", "Content-Length": bytes.length }).end(bytes);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "youtify-download-smoke-"));
  try {
    const options = { title: "Artist - Track", stream: "https://audio.youtify.local/stream?key=test-audio-0001" };
    const dialog = { chooseProfileFolder: async () => dir };
    const original = await exportMp3(dialog, options, server.address().port);
    assert.equal(original.status, "saved");
    assert.deepEqual(await fs.promises.readFile(original.file), bytes);
    const duplicate = await exportMp3(dialog, options, server.address().port);
    assert.equal(duplicate.status, "saved");
    assert.notEqual(original.file, duplicate.file);
    const invalid = await exportMp3({}, { ...options, stream: "https://external.test/stream?key=test-audio-0001" }, server.address().port);
    assert.equal(invalid.status, "unavailable");
    console.log("Current-track saving uses the local playback stream and avoids overwriting files.");
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true });
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
const { savePlaybackSource } = require(path.resolve(process.argv[2]));
async function checkTransfer() {
  const root=await fs.promises.mkdtemp(path.join(os.tmpdir(),"transfer-test-"));
  const file=path.join(root,"sample");
  const span=256*1024, total=span*4+123;
  const sample=Buffer.alloc(total);
  for(let i=0;i<total;i++)sample[i]=i%251;
  let peak=0,busy=0;
  function source(mode) {
    return async (_,signal,range)=>{
      const [,a,b]=range.match(/^bytes=(\d+)-(\d+)$/);
      const start=Number(a),end=Math.min(Number(b),total-1);
      peak=Math.max(peak,++busy);
      await new Promise(resolve=>setTimeout(resolve,start===span?20:1));
      busy--;
      if(mode==="interrupt" && start===span)throw Error("network");
      const body=sample.subarray(start,end+1);
      const headers={"Content-Type":mode==="change" && start?"audio/webm":"audio/mp4; codecs=aac",
        "Content-Range":"bytes "+start+"-"+end+"/"+(mode==="size" && start?total+1:total)};
      if(mode==="misaligned")headers["Content-Range"]="bytes 1-5/6";
      if(mode==="large")headers["Content-Range"]="bytes 0-262143/536870913";
      if(mode==="length")headers["Content-Length"]="5";
      return new Response(mode==="short"?body.subarray(1):mode==="long"?Buffer.concat([body,Buffer.from("x")]):body,{status:206,headers});
    };
  }
  try {
    assert.equal(await savePlaybackSource(null,file,source("ok")),"m4a");
    assert.equal(peak,3);
    assert.deepEqual(await fs.promises.readFile(file),sample);
    await assert.rejects(savePlaybackSource(null,file,source("ok")));
    assert.deepEqual(await fs.promises.readFile(file),sample);
    await fs.promises.unlink(file);
    await assert.rejects(savePlaybackSource(null,file,async()=>new Response(sample,{headers:{"Content-Length":total+1}}),true));
    assert.equal(fs.existsSync(file),false);
    assert.equal(await savePlaybackSource(null,file,async()=>new Response(sample),true),"original");
    assert.deepEqual(await fs.promises.readFile(file),sample);
    await fs.promises.unlink(file);
    for(const mode of ["change","size","interrupt","misaligned","large","short","long","length"]) {
      await assert.rejects(savePlaybackSource(null,file,source(mode)),undefined,mode);
      assert.equal(fs.existsSync(file),false,mode);
    }
    console.log("Parallel assembly, existing file, response bounds, length, type and interrupted transfer passed");
  } finally { await fs.promises.rm(root,{recursive:true,force:true}); }
}
checkTransfer().catch(e=>{console.error(e);process.exitCode=1;});
