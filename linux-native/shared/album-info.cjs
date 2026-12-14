const fs=require("node:fs"),file=process.argv[2];
let src=fs.readFileSync(file,"utf8");
function edit(a,b){
  if(src.split(a).length!==2)throw Error(a);
  src=src.replace(a,()=>b);
}
const marker="  const albums = reactExports.useMemo(() => {";
edit(marker,`  const [discography,setDiscography]=reactExports.useState(null);
  reactExports.useEffect(()=>{
    let active=true;
    if(artist.source!=="soundcloud")void api.getRecommendations({releaseArtist:artist.name}).then(items=>{
      if(active && Array.isArray(items))setDiscography({artist:artist.name,items});
    }).catch(()=>{});
    return ()=>{active=false};
  },[artist.name,artist.source]);
${marker}
    const metadata=new Map();
    if(discography?.artist===artist.name)for(const item of discography.items){
      const key=albumNavigationKey(item.title);
      if(key && !metadata.has(key))metadata.set(key,item);
    }`);
edit("return sortByNumericRank(releases, release => release.tracks.length);",`for(const release of releases){
      const meta=metadata.get(albumNavigationKey(release.name));
      if(meta && meta.count>=release.tracks.length){
        release.totalTracks=meta.count;
        release.single=meta.single;
      }
    }
    return sortByNumericRank(releases, release => release.totalTracks||release.tracks.length);`);
edit("}, [tracks, releaseTracks]);","}, [tracks, releaseTracks,discography,artist.name]);");
edit("album.tracks.length) })","album.totalTracks || album.tracks.length) })");
edit("                add(row.artist);","                performerNames(row,null).forEach(add);");
edit('if(names.size<2)return jsxRuntimeExports.jsx("p",{children:album.artist});',`const credit=name=>jsxRuntimeExports.jsx("button",{
                type:"button",className:"track-card-artist-button",
                style:{display:"inline",padding:0,color:"inherit",font:"inherit",whiteSpace:"normal",textAlign:"left"},
                title:tr("Открыть исполнителя")+" — "+name,
                onClick:e=>{e.stopPropagation();void onOpenTrackArtist({artist:name,artistNames:[name],title:playlist.name,platform:"youtube"})},
                children:name
              },name);
              if(names.size<2)return jsxRuntimeExports.jsx("p",{children:names.size?credit([...names.values()][0]):album.artist});`);
edit('children:album.compilation?album.artist:tr("Разные исполнители")','children:album.artist||tr("Разные исполнители")');
edit('children:[...names.values()].join(" · ")','children:[...names.values()].flatMap((name,i)=>i?[" · ",credit(name)]:[credit(name)])');
fs.writeFileSync(file,src);
