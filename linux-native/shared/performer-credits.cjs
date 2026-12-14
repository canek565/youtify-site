const fs=require('fs'),file=process.argv[2];
let t=fs.readFileSync(file,'utf8');
function edit(a,b){
 if(!t.includes(a))throw Error(a);
 t=t.replace(a,()=>b);
}
function performerNames(track,source){
 const names=[],seen=new Set();
 function add(value){
   if(typeof value!=="string")return;
   const name=value.trim(),key=artistProfileKey(name);
   if(!key || seen.has(key) || (names.length && artistProfileKey(track.artist)===key))return;
   seen.add(key);names.push(name);
 }
 add(track.artist);
 const sources=[track,track.youtubeRecording,source?.performers,checkedYouTube(track)];
 for(const item of sources){
   if(!item)continue;
   for(const title of [item.title,item.originalTitle]){
     const match=String(title||"").match(/(?:^|[\s([])(?:feat(?:uring)?|ft)\.?\s+([^\])]+)/iu);
     if(match)for(const name of match[1].split(/\s+&\s+|,\s+/))add(name);
   }
   if(Array.isArray(item.artistNames))for(const artist of item.artistNames)add(artist?.name||artist);
 }
 return names;
}
function performerCredit(track,source,open,className){
 const names=performerNames(track,source);
 const player=className==="player-artist-button";
 if(!names.length)return jsxRuntimeExports.jsx("span",{className,children:track.artist});
 const button=(name,index)=>jsxRuntimeExports.jsx("button",{
   type:"button",className:className+(player?"":" track-card-artist-button"),
   style:names.length>1?{display:"inline",padding:0,font:"inherit",color:"inherit",verticalAlign:"baseline"}:undefined,
   title:tr("Открыть исполнителя")+" — "+name,
   onClick:e=>{e.stopPropagation();void open(index?{artist:name,title:track.title,platform:"youtube",artistNames:[name]}:track)},
   children:name
 },name);
 if(names.length===1)return button(names[0],0);
 return jsxRuntimeExports.jsx("span",{className,title:names.join(", "),
   style:{display:"block",whiteSpace:"nowrap",textOverflow:"ellipsis",overflow:"hidden",minWidth:0,maxWidth:player?"85%":"100%",flex:player?"0 0 auto":undefined},
   children:names.flatMap((name,index)=>index?[", ",button(name,index)]:[button(name,index)])});
}
const start=t.indexOf("function TrackArtistButton("),end=t.indexOf("const TrackAlbumNavigation",start);
if(start<0||end<start)throw Error("credit component");
t=t.slice(0,start)+performerNames.toString()+"\n"+performerCredit.toString()+`
function TrackArtistButton({track,onOpenTrackArtist,className="track-card-artist"}){
 const source=useStore(state=>state.current?.id===track.id?state.currentSource:null);
 return performerCredit(track,source,onOpenTrackArtist,className);
}
`+t.slice(end);
edit('jsxRuntimeExports.jsx("button", { type: "button", className: "player-artist-button", onClick: onArtistClick, title: tr("Открыть исполнителя"), children: current.artist })','performerCredit(current,activeDownloadSource,onArtistClick,"player-artist-button")');
edit('const openCurrentArtist = () => { if (current) void openTrackArtist(current); };','const openCurrentArtist = (artistTrack=current) => { if (artistTrack) void openTrackArtist(artistTrack); };');
const mark='...((isLiveTrack(track) || usesVideoCut(track) || playable.albumDuration)';
edit(mark,'performers: recording && {title:recording.title,originalTitle:recording.originalTitle,artistNames:recording.artistNames},\n        '+mark);
fs.writeFileSync(file,t);
