const fs = require("node:fs");
const assert = require("node:assert/strict");
const code = fs.readFileSync("linux-native/renderer/assets/index-Be2QB7rW.js","utf8");
const display={devicePixelRatio:1};const art = Function("window","return " + code.slice(code.lastIndexOf("function linuxArtwork(")))(display);
for (const [url, size] of [
 ["https://cdn-images-1.dzcdn.net/images/cover/abc/1000x1000-000000.jpg","120x120"],
 ["https://lh3.googleusercontent.com/foo=w800-h800-l90","w128-h128"],
 ["https://i1.sndcdn.com/artworks-abc-t500x500.jpg","-large.jpg"]]) {
 const props=art({artwork:url,youtubeId:"U-jLUxAzaHs"},128,true);
 assert.ok(props.src.includes(size));
 assert.equal(props.loading,"eager");
 const image={src:props.src,getAttribute(){return this.src}};
 props.onError({currentTarget:image});
 assert.equal(image.src,url);
 props.onError({currentTarget:image});
 assert.equal(image.src,"https://i.ytimg.com/vi/U-jLUxAzaHs/hqdefault.jpg");
 props.onError({currentTarget:image});
 assert.ok(image.src.endsWith("hqdefault.jpg"));
}
assert.equal(art({artwork:"data:image/png;base64,abc"},128).loading,"lazy");
console.log("Linux thumbnails and bounded fallback passed");
const cover={artwork:"https://cdn-images.dzcdn.net/images/cover/abc/1000x1000-000000.jpg"};
assert.ok(art(cover,128).src.includes("120x120"));
assert.ok(art(cover,400).src.includes("250x250"));
display.devicePixelRatio=2;
assert.ok(art(cover,400).src.includes("500x500"));
