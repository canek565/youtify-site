const {saveSelectedTrack}=require("../shared/save-selected.cjs");
const assert=require("assert/strict");
(async()=>{
 for(const status of ["unavailable","cancelled","failed","saved","service_required"]){
  const calls=[];
  const result=await saveSelectedTrack({stream:"fixture"}, {},()=>({url:"linked"}),async o=>{calls.push(o);return {status:calls.length===1?status:"saved"}});
  assert.equal(calls.length,status==="unavailable"?2:1);
  if(calls.length===2){assert.equal(calls[1].stream,undefined);assert.equal(calls[1].source,"linked");assert.equal(result.status,"saved")}
 }
 for(const link of [null,{preview:true,url:"preview"},{url:"same"}]){
  let n=0;
  await saveSelectedTrack({source:"same"},{},()=>link,async()=>{n++;return {status:"unavailable"}});
  assert.equal(n,1);
 }
 console.log("Save selection tests passed");
})().catch(e=>{console.error(e);process.exitCode=1});
