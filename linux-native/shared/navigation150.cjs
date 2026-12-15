const fs=require("fs"),file=process.argv[2];
let s=fs.readFileSync(file,"utf8").replaceAll("\r\n","\n");
function edit(from,to){if(!s.includes(from))throw Error(from);s=s.replace(from,()=>to)}
edit("function ProfileView({ onOpenArtist, onOpenTrackArtist }) {",`function listeningTotal(id,recent){
  if(!id)return recent.length;
  try{
    const saved=JSON.parse(localStorage.getItem("youtify-taste-v1:"+id)||"[]");
    const known=new Set();
    let total=0;
    for(const row of saved){
      if(!row?.artist||!row.title)continue;
      known.add(playlistTrackIdentity(row));
      total+=Number.isSafeInteger(row.plays)&&row.plays>0?row.plays:1;
    }
    for(const row of recent){
      const key=playlistTrackIdentity(row);
      if(!known.has(key)){total++;known.add(key)}
    }
    return total;
  }catch{return recent.length}
}
function ProfileView({ onOpenArtist, onOpenTrackArtist }) {`);
edit("const recent = filterLive(userData.recentTracks, allowLive);",`const recent = filterLive(userData.recentTracks, allowLive);
  const playTotal=reactExports.useMemo(()=>listeningTotal(activeProfileId,userData.recentTracks),[activeProfileId,userData.recentTracks]);`);
edit('recent.length, likedTracks.length)', 'playTotal, likedTracks.length)');
edit('profile.likedTracks.length, profile.recentTracks.length)', 'profile.likedTracks.length, listeningTotal(profile.id,profile.recentTracks))');
edit('function ArtistView({ artist, onBack, onOpenTrackArtist }) {','function ArtistView({ artist, onBack, onOpenTrackArtist, albumRoute, pushAlbum }) {');
edit('  const openAlbum = album => {\n    setLocalAlbum({',`  reactExports.useEffect(()=>{
    setLocalAlbum(albumRoute||null);
    setSelectedAlbum(albumRoute?.title||artist.openedAlbum?.title||null);
    setPopularOpen(Boolean(albumRoute||artist.openedAlbum));
    setTrackOrder("catalog");
  },[albumRoute,artist]);
  const openAlbum = album => {
    pushAlbum({`);
edit('  const closeAlbum = () => {','  const closeAlbum = () => {\n    if(albumRoute){onBack();return}');
edit('  const navigate = (nextView) => {\n    if (nextView === view) return;',`  const navigate = (nextView) => {
    if(nextView==="artist"){
      const artist=useStore.getState().selectedArtist;
      if(!artist)return;
      if(view==="artist"&&history[historyIndex]?.artist===artist)return;
      const routes=[...history.slice(0,historyIndex+1),{artist}];
      setHistory(routes);
      setHistoryIndex(routes.length-1);
      setView("artist");
      return;
    }
    if (nextView === view) return;`);
edit('  const goBack = () => {',`  const pushAlbum=album=>{
    const routes=[...history.slice(0,historyIndex+1),{artist:selectedArtist,album}];
    setHistory(routes);
    setHistoryIndex(routes.length-1);
  };
  const showRoute=route=>{
    ++artistNavigation.current;
    if(route?.artist){openArtist(route.artist);setView("artist")}
    else setView(route);
  };
  const goBack = () => {`);
s=s.replaceAll("setView(history[index]);","showRoute(history[index]);");
edit("jsx(ArtistView, { artist: selectedArtist, onBack: goBack","jsx(ArtistView, { artist: selectedArtist, albumRoute:history[historyIndex]?.album, pushAlbum, onBack: goBack");
fs.writeFileSync(file,s);

