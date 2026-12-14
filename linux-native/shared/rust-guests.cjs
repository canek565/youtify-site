const fs=require("node:fs");
function rustGuests(a,b){
 const engine=typeof recordingEngine==="function"?recordingEngine():globalThis[Symbol.for("youtify.track-engine")];
 if(!engine?.guest_match)return null;
 const fields=t=>[t.title,t.originalTitle,t.artist,...(Array.isArray(t.artistNames)?t.artistNames:[])].map(n=>String(n?.name??n??"").replaceAll("\0"," ")).join("\0");
 const encoder=new TextEncoder();
 const left=encoder.encode(fields(a)),right=encoder.encode(fields(b));
 const size=left.length+right.length;
 const ptr=engine.guest_buffer(size);
 if(!ptr)return null;
 const bytes=new Uint8Array(engine.memory.buffer,ptr,size);
 bytes.set(left);bytes.set(right,left.length);
 const result=engine.guest_match(left.length);
 return result<0?null:!!result;
}
for(const file of process.argv.slice(2)){
 const t=fs.readFileSync(file,"utf8");
 const marker="function compatibleGuests(a,b){";
 if(t.split(marker).length!==2)throw Error(file);
 const modified=t.replace(marker,()=>rustGuests.toString()+"\n"+marker+`
 if(![a.title,b.title,a.originalTitle,b.originalTitle].some(s=>/feat|ft/i.test(s)))return true;
 const matched=rustGuests(a,b);
 if(matched!==null)return matched;`);
 fs.writeFileSync(file,modified.replace('"guests-v1"','"guests-v2"'));
}
