"use strict";
const assert=require("node:assert/strict");
const path=require("node:path");
const map=require(path.resolve(process.argv[2]||"linux-native/runtime","out/catalog-backend.cjs"));
const artistId="UC"+"a".repeat(22);
const albumId="MPREb_"+"b".repeat(12);
const nav=(browseId,pageType)=>({navigationEndpoint:{browseEndpoint:{browseId,browseEndpointContextSupportedConfigs:{browseEndpointContextMusicConfig:{pageType}}}}});
const credit=text=>({text,...nav(artistId,"MUSIC_PAGE_TYPE_ARTIST")});
const col=(...runs)=>({musicResponsiveListItemFlexColumnRenderer:{text:{runs}}});
const song={playlistItemData:{videoId:"abcdefghijk"},flexColumns:[col({text:"Песня"}),col({text:"Song • "},credit("А"),{text:", "},credit("Б"),{text:" • Альбом • 1.2M plays • 4:03"})]};
const release={id:albumId,title:"Сборник",artist:"Various Artists",year:"2024",artwork:"cover"};
const [t]=map(1,[null,{},song]);
assert.equal(t.title,"Песня");
assert.equal(t.artist,"А, Б");
assert.equal(t.artistBrowseId,artistId);
assert.equal(t.album,"Альбом");
assert.equal(t.durationMs,243000);
assert.equal(t.plays,1200000);
assert.deepEqual(t.artistNames,["А","Б"]);
const album=map(1,[song,song],{release});
assert.equal(album.length,2);
assert.equal(album[0].compilation.id,albumId);
assert.equal(album[0].artwork,"cover");
assert.equal(album[0].musicVideoType,"MUSIC_VIDEO_TYPE_ATV");
const video={videoId:"abcdefghijk",title:{simpleText:"Title"},badges:[{metadataBadgeRenderer:{style:"BADGE_STYLE_TYPE_LIVE_NOW"}}],
ownerBadges:[{metadataBadgeRenderer:{style:"BADGE_STYLE_TYPE_VERIFIED_ARTIST"}}],
lengthText:{simpleText:"1:00:03"},viewCountText:{simpleText:"1,000,100 views"}};
const videos=map(2,[video,video,{},null]);
assert.equal(videos.length,1);
assert.equal(videos[0].durationMs,3603000);
assert.equal(videos[0].plays,1000100);
assert.ok(videos[0].isLive && videos[0].channelVerified);
const person={...nav(artistId,"MUSIC_PAGE_TYPE_ARTIST"),flexColumns:[col({text:"Artist"}),col({text:"Artist • 2.5M subscribers"})]};
assert.equal(map(3,[person,person]).length,1);
assert.equal(map(3,[person])[0].popularity,2500000);
assert.deepEqual(map(3,[{...person,...nav(artistId,"MUSIC_PAGE_TYPE_ALBUM")}]),[]);
const disc={...nav(albumId,"MUSIC_PAGE_TYPE_ALBUM"),flexColumns:[col({text:"Альбом"}),col({text:"Album • "},credit("Артист"),{text:" • 2008"})]};
assert.deepEqual(map(4,[disc,disc],{phrase:"Артист Альбом"}),[{id:albumId,title:"Альбом",artist:"Артист",artistId,type:"Album",year:"2008"}]);
assert.deepEqual(map(4,[disc],{phrase:"Other"}),[]);
for(let i=1;i<=4;i++)assert.deepEqual(map(i,[null,{},[]]),[]);
console.log("Rust catalog tests passed");
{ const song = id => ({musicResponsiveListItemRenderer:{id}});
const tree = {z:[song(3),true,null,1.4,-5,"test"], a:{children:[song(1),song(1)]}};
assert.deepEqual(map(5, JSON.stringify(tree)).map(x=>x.id),[3,1,1]);
assert.deepEqual(map(5, tree).map(x=>x.id),[3,1,1]);
assert.deepEqual(map(6,{inner:{videoRenderer:{id:3}},videoRenderer:{id:2},compactVideoRenderer:{id:1}}).map(x=>x.id),[1,2,3]);
assert.deepEqual(map(6,tree),[]);
assert.equal(map(5,"{"),null);
assert.equal(map(5,JSON.stringify(Array.from({length:1000},(_,i)=>song(i)))).length,1000);
console.log("Nested catalog tests passed");

}{
 const row={musicResponsiveListItemRenderer:{...song,flexColumns:[col({text:"Хит (feat. Guest) [Official Audio]"}),song.flexColumns[1]]}};
 const json=JSON.stringify({nested:[row],extra:"} '\\"});
 const html="script data: '"+json.replaceAll('"',"\\x22")+"' ; end";
 assert.equal(map(7,html)[0].title,"Хит (feat. Guest)");
 assert.deepEqual(map(7,html),map(8,json));
 assert.equal(map(7,"unrelated"),null);
 assert.equal(map(7,"data: '{musicResponsiveListItemRenderer"),null);
 for(const tail of ["Live","4K","HD","Lyrics","Visualizer","Music Video","Audio","Official HD"]){
   const original="Song (feat. X) ["+tail+"]";
   const [result]=map(9,{videoRenderer:{...video,title:{simpleText:original}}});
   assert.equal(result.title,"Song (feat. X)");
   assert.equal(result.originalTitle,original);
 }
 const good={mimeType:"audio/mp4",url:"https://example.org/a",bitrate:128000};
 const other={...good,mimeType:"audio/webm"};
 assert.deepEqual(map(10,{streamingData:{formats:[null,good,{...good,url:"http://example.org/a"}],adaptiveFormats:[{...good,mimeType:"video/mp4"},other]}}),[good,other]);
 console.log("Search and audio pipeline passed");
}
