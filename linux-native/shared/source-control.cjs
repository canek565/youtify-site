const fs=require("fs"), path=require("path");
const file=process.argv[2];
let code=fs.readFileSync(file,"utf8").replaceAll("\r\n","\n");
function swap(a,b){
 if(code.split(a).length!==2)throw Error(a);
 code=code.replace(a,()=>b);
}
function section(a,b,patch){
 const i=code.indexOf(a),j=code.indexOf(b,i+1);
 if(i<0||j<0)throw Error(a);
 code=code.slice(0,i)+patch+code.slice(j);
}
section("  const cyclePreference = () => {","  const toggleDiscord =", "");
const pos=code.indexOf('className: `preference-button');
const start=code.lastIndexOf('jsxRuntimeExports.jsxs(',pos),end=code.indexOf('\n      ),',pos);
if(pos<0||end-start>2000||end<pos)throw Error("control");
code=code.slice(0,start)+'jsxRuntimeExports.jsx(SourceControl, {})'+code.slice(end+8);
swap('function rememberPlayedTrack(currentState, track) {','function rememberPlayedTrack(currentState, track) {\n  tasteHistory(currentState,track);');
swap('    const history = state.userData.recentTracks;',`    await loadTrackRanker().catch(()=>{});
    if (profile !== profileSession || homeMixInFlight) return;
    const history = tasteHistory(state);
    const saved = [...new Map(state.playlists.flatMap(list=>list.tracks||[]).filter(t=>t?.title&&t.artist).map(t=>[playlistTrackIdentity(t),t])).values()];
    const savedKeys = new Set(saved.map(playlistTrackIdentity));
    const likedKeys = new Set(state.liked.map(playlistTrackIdentity));`);
swap('...history.slice(0, 30).map((track, index) => [artistId(track.artist), 0, 0, 2, index]),',`...history.map((track,index)=>[artistId(track.artist),track.mixGenre?.id||0,recordingId(track),2,index,track.plays]),
      ...saved.map(track=>[artistId(track.artist),track.mixGenre?.id||0,recordingId(track),32,0]),`);
swap('...state.liked.slice(0, 60).map(track => [artistId(track.artist), 0, 0, 1, 0]),','...state.liked.map(track=>[artistId(track.artist),track.mixGenre?.id||0,recordingId(track),1,0]),');
swap('const seeds = createMixPlanner(signals).tastes(8);',`const rankedArtists = createMixPlanner(signals).tastes(artistIds.size);
    const seeds = rankedArtists.slice(0,6);
    const tail = rankedArtists.slice(6);
    const offset = Math.floor(Math.random()*tail.length);
    seeds.push(...tail.slice(offset).concat(tail.slice(0,offset)).slice(0,2));`);
swap('for (const row of signals) row[1] = artistGenres.get(row[0]) || 0;', 'for (const row of signals) row[1] = artistGenres.get(row[0]) || row[1];');
swap('const flags = 8 | (liked ? 1 : 0)', 'const flags = 8 | (savedKeys.has(playlistTrackIdentity(track)) ? 32 : 0) | (liked || likedKeys.has(playlistTrackIdentity(track)) ? 1 : 0)');
swap('for (const track of state.liked.slice(0, 60)) add(track, true);','for (const track of state.liked) add(track,true);\n      for (const track of saved) add(track);');
swap('for (const track of history.slice(0, 30)) add(track);','for (const track of state.userData.recentTracks) add(track);');
swap('if (!started && !reloaded) {','if (playbackEngine()?.widget_action(true,started,ready,true,reloaded,0,0,true) === 3) {');
section('        if (!started && method === "playProgress"', '          started = true;',`        const state = useStore.getState();
        const action=playbackEngine()?.widget_progress(started,state.playing,method==="seek",value.currentPosition,state.progress);
        if(action===3){send("seekTo",Math.round(state.progress*1000));return;}
        if(action===0)return;
        if(action===2 || (action==null && !started && method==="playProgress" && value.currentPosition>0 && state.playing)){
`);
section('      if (abandoned || started || useStore.getState().soundCloudRecording !== recording) return;', '    }, 250);',`      const now=performance.now();
      const state=useStore.getState();
      const action=playbackEngine()?.widget_action(!abandoned && state.soundCloudRecording===recording,started,ready,state.playing,reloaded,now-waitingSince,now-lastPlay,false);
      if(action===1) send("getDuration");
      if(action===2) requestPlay();
      if(action===3||action===4) retry();
      if(action===5) waitingSince=now;
`);
code='import {playbackEngine} from "./track-ranker.js";\n'+code+'\n'+fs.readFileSync(path.join(__dirname,'source-control.js'),'utf8');
fs.writeFileSync(file,code);
