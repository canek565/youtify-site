const fs=require("fs");
const [recording,bridge,bundle]=process.argv.slice(2);
for (const file of [recording,bridge]){
 const t=fs.readFileSync(file,"utf8");
 const needle="  const key = compactName(recordingTitle(uncredited));";
 if(t.split(needle).length!==2)throw Error(file);
 fs.writeFileSync(file,t.replace(needle,()=>String.raw`  const cleaned = recordingTitle(uncredited);
  const theme = cleaned.match(/^theme\s+(?:from|of)\s+["“‘«']?(.+?)["”’»']?$/i);
  const key = compactName(theme ? theme[1]+" Theme" : cleaned);`));
}
let t=fs.readFileSync(bundle,"utf8").replaceAll("\r\n","\n");
const i=t.indexOf('      const releases = await api.searchAlbums(title + " " + name);');
const j=t.indexOf('    };\n    void load().then(update',i);
if(i<0||j<i)throw Error("album loader");
t=t.slice(0,i)+`      const search = phrase => api.searchAlbums(phrase).catch(()=>[]);
      const [byTitle, byArtist] = await Promise.all([search(title),search(title+" "+name)]);
      if(!active)return [];
      const releases=[...new Map([...byTitle,...byArtist].filter(r=>albumNavigationKey(r.title)===albumNavigationKey(title)).map(r=>[r.id,r])).values()];
      const owns=r=>(r.artistId && r.artistId===artist.id) || artistProfileKey(r.artist)===key;
      const seed=requestedAlbum.seedTrack;
      const matchesSeed=t=>sameLibraryRecording(t,seed) || (trackArtistMatches(t.artist,name) &&
        albumNavigationKey(canonicalTitle(t.title))===albumNavigationKey(canonicalTitle(seed.title)) &&
        (!seed.durationMs || !t.durationMs || Math.abs(seed.durationMs-t.durationMs)<7000));
      for(const release of [...releases.filter(owns),...releases.filter(r=>!owns(r))].slice(0,4)){
        if(!active)return [];
        const items=await api.getAlbumTracks(release).catch(()=>[]);
        if(!items.length)continue;
        if(owns(release) && !isCompilation(release))return items;
        if(items.some(matchesSeed))return items.map(t=>({...t,compilation:release}));
      }
      return [];
`+t.slice(j);
t=t.replace('    const albumTracks = catalogAlbum.tracks;', '    const albumTracks = catalogAlbum.tracks;\n    if(albumTracks.some(t=>t.compilation))return albumTracks;');
t=t.replace('album: { artist: artist.name, loading: trackListLoading, sortControl }','album: { artist: exactAlbum?.some(t=>t.compilation) ? tr("Разные исполнители") : artist.name, compilation: !!exactAlbum?.some(t=>t.compilation), loading: trackListLoading, sortControl }');
const credits=String.raw`album && (() => {
              const names=new Map();
              const add=value=>{
                const label=String(value||"").trim();
                if(label && !/^(various artists|разные исполнители)$/i.test(label))names.set(label.toLowerCase(),label);
              };
              for(const row of tracks){
                add(row.artist);
                const guest=row.title?.match(/[(\[]\s*(?:feat(?:uring)?|ft)\.?\s+([^\])]+)[\])]/i);
                if(guest)guest[1].split(/\s+&\s+/).forEach(add);
              }
              if(names.size<2)return jsxRuntimeExports.jsx("p",{children:album.artist});
              return jsxRuntimeExports.jsxs("details",{style:{marginBlock:"8px",fontSize:"13px"},children:[
                jsxRuntimeExports.jsx("summary",{style:{cursor:"pointer"},children:album.compilation?album.artist:tr("Разные исполнители")}),
                jsxRuntimeExports.jsx("div",{className:"album-credits",style:{whiteSpace:"normal",overflowWrap:"anywhere",lineHeight:1.6,maxHeight:"11em",overflowY:"auto"},children:[...names.values()].join(" · ")})
              ]});
            })()`;
const header='album && jsxRuntimeExports.jsx("p", { children: album.artist })';
if(!t.includes(header))throw Error("album header");
t=t.replace(header,()=>credits);
fs.writeFileSync(bundle,t);
