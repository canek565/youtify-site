const assert = require("node:assert/strict");
const src = process.argv[2] ? require("node:fs").readFileSync(process.argv[2],"utf8") : require("../shared/linux200.json").clip;
const section = (a,b) => src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const match = new Function(section("const reviewedClips=", "const clipResults=")+
    section("function clipSearchTrack(", "function openMusicClip(")+
    "return (t,rows=reviewedClips)=>musicClipChoices(clipSearchTrack(t),rows)[0]?.id")();
for(const title of ["Fuck","F**k","Oliver Tree - Fuck [Official Music Video]"])
  assert.equal(match({artist:"Oliver Tree",title}),"H8QQHGupPrs");
assert.equal(match({artist:"Other",title:"Fuck"}),undefined);
const song={artist:"Fixture",title:"Sample"};
const video=title=>({artist:"FixtureVEVO",title,youtubeId:"fixture0001",videoResult:true});
for(const label of ["Official Music Video","M/V","Официальный видеоклип","Офіційний кліп","Vídeo Oficial","Clip Officiel"])
  assert.equal(match(song,[video("Fixture - Sample ["+label+"]")]),"fixture0001",label);
for(const label of ["Live","Cover","Remix","Official Audio","Lyrics","Teaser"])
  assert.equal(match(song,[video("Fixture - Sample ["+label+"]")]),undefined,label);
console.log("Clip metadata checks passed");
