const assert=require('node:assert/strict');
const path=require('node:path');
const dir=path.resolve(process.argv[2]);
const engine=require(path.join(dir,'track-engine.cjs'));
const handlers={};
const pending=[];
require(path.join(dir,'audio-requests.cjs')).registerAudioRequests({handle:(k,f)=>handlers[k]=f},
  (_,opts,signal)=>new Promise((resolve,reject)=>pending.push({resolve,reject,signal})));
const run=t=>handlers["youtube:stream"](null,"id",{playbackToken:t});
const cancel=t=>handlers["youtube:cancel"](null,t);
(async()=>{
 const a="a".repeat(36),b="b".repeat(36);
 const first=run(a),second=run(a),other=run(b);
 assert.equal(pending[0].signal,pending[1].signal);
 pending[0].resolve(1);assert.equal(await first,1);
 cancel(a);cancel(a);assert.ok(pending[1].signal.aborted);
 assert.ok(!pending[2].signal.aborted);
 assert.equal(await run(a),null);
 pending[1].resolve(2);assert.equal(await second,null);
 const again=run(a);assert.ok(!pending[3].signal.aborted);
 pending[3].reject(Error("failed"));await assert.rejects(again);
 pending[2].resolve(3);assert.equal(await other,3);
 for(const token of [undefined,"z".repeat(36),"Б".repeat(36)]){
   const q=run(token);assert.equal(pending.at(-1).signal,undefined);
   pending.at(-1).resolve(7);assert.equal(await q,7);
 }
 assert.equal(engine.extractor_retention(false,true,false),4000);
 assert.equal(engine.extractor_retention(true,true,false),1500);
 assert.equal(engine.audio_tick(3,3.25,true,false),0);
 assert.equal(engine.audio_tick(3,3.25,false,false),1);
 assert.equal(engine.audio_tick(3,2,true,false),1);
 assert.equal(engine.audio_tick(3,3.02,true,true),1);
 console.log("Audio sessions passed");
})();
