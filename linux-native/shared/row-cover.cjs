(function patch(){
const fs=require('fs'),f=process.argv[2];let s=fs.readFileSync(f,'utf8')
const start=s.indexOf('function TrackRow('),at=s.indexOf('const isLiked = favoriteMatch(liked,originalTrack,track);',start);
const token='LinuxTrackArtwork,{track,index}',cover=s.indexOf(token,at),end=cover+token.length;
if(start<0||at<start||cover<at||cover-at>8000)throw Error('Missing Linux row');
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
fs.writeFileSync(f,s.slice(0,start)+chooseRowCover.toString()+'\n'+s.slice(start,at)+code+s.slice(at,cover)+'LinuxTrackArtwork,{track:rowCover===track.artwork?track:{...track,artwork:rowCover},index}'+s.slice(end))
})()
