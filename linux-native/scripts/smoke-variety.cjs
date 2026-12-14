const assert=require("node:assert/strict");
const fs=require("node:fs");
const engine=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(process.argv[2])),{catalog:{same_recording:()=>0}}).exports;
function run(rows,mode,focus=0,limit=25){
  const ptr=engine.prepare_mix_rows(rows.length);
  const input=new Uint32Array(engine.memory.buffer,ptr,8*rows.length);
  input.fill(0);
  rows.forEach((r,i)=>input.set(r,8*i));
  const n=engine.build_personal_playlist(rows.length,limit,mode,focus);
  const result=new Uint32Array(engine.memory.buffer,ptr,8*n);
  return Array.from({length:n},(_,i)=>result[8*i+7]);
}
const signals=Array.from({length:10},(_,i)=>[i+1,3,i+1,1]);
assert.deepEqual(run(signals,5,2147483648,8),[1,2,3,4,5,6,9,10]);
const rows=[...signals,[1,3,1,9],[2,3,2,11]];
assert.deepEqual(run(rows,3),[10]);
for(let i=1;i<=25;i++)for(let j=0;j<10;j++)rows.push([i,3,i*100+j,8,0,i<=10?95:15]);
rows.push([27,9,888,8],[28,8,889,8,0,10,1],rows[22]);
for(const mode of [0,1,2]){
  const picks=run(rows,mode,mode===2?1:3).map(i=>rows[i]);
  assert.equal(new Set(picks.map(r=>r[2])).size,25);
  assert.ok(picks.every(r=>r[0]!==27));
  if(mode===2){
    assert.equal(picks[0][0],1);
    assert.ok(picks.filter(r=>r[0]!==1).length>=15);
    assert.ok(picks.some(r=>r[0]===28));
  }else assert.ok(picks.filter(r=>r[0]>10).length>=12);
  console.log(mode,new Set(picks.map(r=>r[0])).size,"artists");
}
assert.deepEqual(run([[1,0,1,1],[1,0,1,9],[2,0,2,8]],2,1),[1]);
