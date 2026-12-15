const assert=require('node:assert/strict'),fs=require('node:fs');
const e=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(process.argv[2])),{catalog:{same_recording:()=>0}}).exports;
const ptr=e.cache_expiry_buffer(60);
const rows=new Float64Array(e.memory.buffer,ptr,60);
for(const [kind,hidden,count] of [[0,true,48],[1,true,40],[0,false,20],[2,false,1]]){
 rows.fill(200);rows[59]=10;
 assert.equal(e.trim_audio_cache(kind,hidden,60,100),count);
 assert.ok(rows[59]<=0);
}
const worker=fs.readFileSync(process.argv[3],'utf8');
assert.ok(!worker.includes('slot.boot()') && worker.includes('idle.unref()') && worker.includes('modulePath, 5000'));
