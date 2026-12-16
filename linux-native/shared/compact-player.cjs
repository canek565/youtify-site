const fs=require("node:fs"),file=process.argv[2];
let s=fs.readFileSync(file,"utf8");
function thumbnail(original,width){
 if(typeof original!=="string")return {src:original};
 const size=playbackEngine()?.cover_resolution?.(width,window.devicePixelRatio||1) || 250;
 let src=original;
 if(/^https:\/\/[\w-]+\.dzcdn\.net\/images\/(cover|artist)\//i.test(original)){
   src=original.replace(/\/(\d+)x\1-/, (part,n)=>Number(n)>size?"/"+size+"x"+size+"-":part);
 }else if(/^https:\/\/[\w-]+\.googleusercontent\.com\//i.test(original)){
   src=original.replace(/=w(\d+)-h(\d+)(?=-|$)/,(part,w,h)=>w===h&&Number(w)>size?"=w"+size+"-h"+size:part);
 }else if(size<=120&&/^https:\/\/i\d*\.sndcdn\.com\/artworks-/.test(original)){
   src=original.replace(/-(?:t500x500|t300x300|original)\.jpg$/,"-large.jpg");
 }
 if(src===original)return {src};
 return {src,onError:event=>{
    const img=event.currentTarget;
    if(img.getAttribute("src")===src)img.src=original;
 }};
}
if(!s.includes("key:current.id,className: \"player-track-credit\""))throw Error("Caption key");
s=s.replace('key:current.id,className: "player-track-credit"', 'key:"credit:"+current.id,className: "player-track-credit"')
 .replace('}, current?.id),\n        current ? jsxRuntimeExports.jsxs(PlayerCaption','}, "title:"+current?.id),\n        current ? jsxRuntimeExports.jsxs(PlayerCaption')
 .replace("function PlayerCaption(",thumbnail.toString()+"\nfunction PlayerCaption(")
 .replace('src: current.artwork, alt: ""','...thumbnail(current.artwork,56), alt: ""')
 .replaceAll('src: track.artwork, alt: "", loading: "lazy"', '...thumbnail(track.artwork,200), alt: "", loading: "lazy"')
 .replace('className: "track-artwork", children: track.artwork ? /* @__PURE__ */ jsxRuntimeExports.jsx("img", { ...thumbnail(track.artwork,200)','className: "track-artwork", children: track.artwork ? /* @__PURE__ */ jsxRuntimeExports.jsx("img", { ...thumbnail(track.artwork,42)')
 .replaceAll('src: artist.artwork,','...thumbnail(artist.artwork,200),')
 .replaceAll('src: album.artwork,','...thumbnail(album.artwork,200),')
 .replace('src: mix.tracks.find(track => track.artwork).artwork,','...thumbnail(mix.tracks.find(track => track.artwork).artwork,96),');
if(!s.includes("linuxArtwork(current") && (!s.includes("thumbnail(track.artwork,42)")||!s.includes('thumbnail(current.artwork,56)')))throw Error("thumbnail");
s=s.replace('cdn-images-\\d+\\.dzcdn','cdn-images(?:-\\d+)?\\.dzcdn')
 .replace('size <= 128 ? "/250x250" : "/500x500"','size <= 128 ? "/120x120" : window.devicePixelRatio>1 ? "/500x500" : "/250x250"');
fs.writeFileSync(file,s);


