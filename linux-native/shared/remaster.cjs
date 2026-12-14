const fs=require("node:fs");
for(const file of process.argv.slice(2)){
 const text=fs.readFileSync(file,"utf8");
 const anchor="function recordingTitle(value) {";
 if(text.split(anchor).length!==2)throw Error(file);
 fs.writeFileSync(file,text.replace(anchor,()=>anchor+String.raw`
  // Normalize only explicit remaster labels, not dates in live sessions or remixes.
  value=String(value||"").replace(/(\(|\[|\s[-–—]\s)\s*(?:(\d{4})\s*[-–—:/]\s*remaster(?:ed)?|remaster(?:ed)?\s*[-–—:/]\s*(\d{4}))\s*(?=[\])]|$)/gi,
    (_,prefix,before,after)=>prefix+"Remastered "+(before||after));`));
}
