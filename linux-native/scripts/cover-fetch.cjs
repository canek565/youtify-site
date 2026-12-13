"use strict";
const pending = new Map();
async function readCover(address) {
  if (typeof address !== "string" || address.length > 2048) return null;
  const url = new URL(address);
  if (url.protocol !== "https:" || url.port || url.username || url.password ||
      !/^(?:i\d+\.sndcdn\.com|i\.ytimg\.com|lh\d+\.(?:googleusercontent|ggpht)\.com|cdn-images-\d+\.dzcdn\.net)$/.test(url.hostname)) return null;
  const response = await fetch(url, {redirect:"error",signal:AbortSignal.timeout(4500)});
  const type=(response.headers.get("content-type") || "").split(";")[0];
  if(!response.ok || !/^image\/(?:jpeg|png|webp|avif)$/.test(type)) {
    await response.body?.cancel();
    return null;
  }
  const chunks=[];
  let size=0;
  for await (const chunk of response.body) {
    size+=chunk.length;
    if(size>768*1024) return null;
    chunks.push(chunk);
  }
  return size ? "data:"+type+";base64,"+Buffer.concat(chunks).toString("base64") : null;
}
module.exports = function cover(address) {
  if(pending.has(address)) return pending.get(address);
  if(pending.size>=8) return Promise.resolve(null);
  const result=readCover(address).catch(()=>null).finally(()=>pending.delete(address));
  pending.set(address,result);
  return result;
};
