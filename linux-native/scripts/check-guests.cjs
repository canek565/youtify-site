const fs=require("node:fs"),assert=require("node:assert/strict");
const wasm=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync("linux-native/shared/track-selection.wasm")),{catalog:{same_recording:()=>0}}).exports;
const encoder=new TextEncoder();
function match(a,b){
 const x=encoder.encode(a),y=encoder.encode(b);
 const ptr=wasm.guest_buffer(x.length+y.length); const view=new Uint8Array(wasm.memory.buffer,ptr,x.length+y.length);
 view.set(x);view.set(y,x.length);
 return wasm.guest_match(x.length);
}
const solo="Let Me Down\0\0Oliver Tree";
for(const [a,b,expected] of [
 [solo,solo,1],[solo,"Let Me Down (feat. blink-182)\0\0Oliver Tree",0],
 ["Song [FT. Zoë]\0\0Artist","Song\0\0Artist\0Zoë",1],
 ["Song\0Song featuring Гость\0Артист","Song\0\0Артист, ГОСТЬ",1],
 ["Song (feat. B & C)\0\0A","Song\0\0A\0B",0],
 ["Song (feat. B & C)\0\0A","Song\0\0A\0B\0C",1],
 ["Song (ft. B)\0\0A","Song (ft. C)\0\0A",0],
 ["Left Alone\0\0A","Left Alone\0\0A",1],
 ["歌 (feat. 月)\0\0星","歌\0\0星\0月",1]
]){
 assert.equal(match(a,b),expected);assert.equal(match(b,a),expected);
}
assert.equal(wasm.guest_buffer(65537),0);
assert.equal(wasm.guest_match(99999),-1);
console.log("20 guest credit checks passed");
