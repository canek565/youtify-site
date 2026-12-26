const fs=require('fs'),file=process.argv[2];
const b=Buffer.alloc(44+32000*4);
b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);
for(let i=44;i<b.length;i+=2)b.writeInt16LE(Math.round(300*Math.sin(i*.09)),i);
const src=fs.readFileSync(file,'utf8');
const out=src.replace(/async function findPlayableRecording[^\n]+/,line=>line+'\nif(track.artist==="Fixture"){const url=URL.createObjectURL(new Blob([Uint8Array.from(atob("'+b.toString("base64")+'"),c=>c.charCodeAt(0))],{type:"audio/wav"}));return {url,recording:track,liveFallback:false};}\n');
if(src===out)throw Error('missing lookup');fs.writeFileSync(file,out);