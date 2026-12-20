(function patch(){
const fs=require('fs'),f=process.argv[2];let s=fs.readFileSync(f,'utf8')
const start=s.indexOf('function TrackRow('),at=s.indexOf('const isLiked = favoriteMatch(liked,originalTrack,track);',start);
const cover=s.indexOf('className: "track-artwork", children: track.artwork ?',at),end=s.indexOf('alt: ""',cover)
if(start<0||at<start||at-start>3000||cover<at||cover-at>6000||end-cover>400||end<cover)throw Error("TrackRow structure changed");
function chooseRowCover(track,selected,playing,saved){
  if(selected && playing?.artwork)return playing.artwork;
  if(saved?.artwork && (!track.artwork || /(?:^|\/)(?:[\w-]+\.)?ytimg\.com\//i.test(track.artwork)))return saved.artwork;
  return track.artwork;
}
const test=require('assert').strict;
const row={artwork:"https://i.ytimg.com/vi/example/default.jpg"};
test.equal(chooseRowCover(row,true,{artwork:'album'}),'album');
test.equal(chooseRowCover(row,false,{artwork:'other'}),row.artwork);
test.equal(chooseRowCover(row,false,null,{artwork:'favorite'}),'favorite');
test.equal(chooseRowCover(row,true,{}),row.artwork);
const code=`const savedCoverTrack = reactExports.useMemo(() => liked.length && (!track.artwork || /ytimg\\.com\\//i.test(track.artwork)) ? liked.find(item => item.artwork && item.album && sameLibraryRecording(item,track)) : null,
    [liked,originalTrack,track.artwork,track.title,track.artist,track.durationMs]);
  const rowCover = chooseRowCover(track,isCurrent,current,savedCoverTrack);
  `;
const fragment=s.slice(cover,end);if(!fragment.includes('thumbnail(track.artwork'))throw Error("thumbnail missing")
fs.writeFileSync(f,s.slice(0,start)+chooseRowCover.toString()+'\n'+s.slice(start,at)+code+s.slice(at,cover)+fragment.replaceAll('track.artwork','rowCover')+s.slice(end))
})()
