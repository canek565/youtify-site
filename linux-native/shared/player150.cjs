const fs=require("fs"),path=require("path");
const [file,main]=process.argv.slice(2);
let s=fs.readFileSync(file,"utf8").replaceAll("\r\n","\n");
function change(a,b){if(!s.includes(a))throw Error(a);s=s.replace(a,()=>b)}
s=s.replace(/^const EXTRA_LOCALES = .*;$/m,()=>"const EXTRA_LOCALES = "+JSON.stringify(require("./renderer-locales.json"))+";");
const start=s.indexOf('jsxRuntimeExports.jsx("div", { className: "segmented", children: APP_LANGUAGES');
const stop=s.indexOf(")) })",start);
if(start<0||stop<0||stop-start>650)throw Error("Language menu");
s=s.slice(0,start)+`jsxRuntimeExports.jsx("select",{value:language,"aria-label":tr("Язык"),onChange:e=>setLanguage(e.target.value),style:{width:"100%",maxWidth:"100%",boxSizing:"border-box",display:"block",background:"#24252b",color:"white",border:"1px solid #777",borderRadius:24,padding:"8px 16px",fontWeight:700,textTransform:"uppercase",cursor:"pointer"},children:APP_LANGUAGES.map(([value,label])=>jsxRuntimeExports.jsx("option",{value,children:label.toUpperCase()},value))})`+s.slice(stop+5);
change('jsxRuntimeExports.jsx("section", { className: "settings-section", children: jsxRuntimeExports.jsx(Mp3Button, {}) }),','');
change('["es","Español"]];','["es","Español"],["fr","Français"],["it","Italiano"]];');
change('const [byTitle, byArtist] = await Promise.all([search(title),search(title+" "+name)]);',`const direct=/^dz:\\d+$/.test(requestedAlbum.seedTrack.id)?api.getAlbumTracks({id:"from-track",title,seedTrack:{id:requestedAlbum.seedTrack.id}}).catch(()=>[]):Promise.resolve([]);
      const catalog=Promise.all([search(title),search(title+" "+name)]);
      const [byTitle,byArtist]=await catalog;
      const albumRows=await Promise.race([direct,catalog.then(([a,b])=>a.length||b.length?Promise.race([direct,new Promise(resolve=>setTimeout(()=>resolve([]),400))]):direct)]);
      if(albumRows.length>1)return albumRows;`.replace('const [byTitle,byArtist]=await catalog;','').replace('return albumRows;','return albumRows; const [byTitle,byArtist]=await catalog;'));
change('if(!items.length)continue;', 'if(!items.length)continue;');
change('if(owns(release) && !isCompilation(release))return items;', 'if(items.length>1 && owns(release) && !isCompilation(release))return items;');
change('album.totalTracks || album.tracks.length','album.totalTracks || album.tracks.length');
change('const [catalogAlbum, setCatalogAlbum] = reactExports.useState(null);',`const [catalogAlbum, setCatalogAlbum] = reactExports.useState(null);
  const [knownCounts,setKnownCounts]=reactExports.useState({});`);
change('if (active) setCatalogAlbum({ id: requestedAlbum.id, tracks });',`if(active){setCatalogAlbum({id:requestedAlbum.id,tracks});if(tracks.length>1)setKnownCounts(old=>({...old,[requestedAlbum.title]:tracks.length}));}`);
change('album.totalTracks || album.tracks.length','knownCounts[album.name] || album.totalTracks || album.tracks.length');
change("if(items.some(matchesSeed))return items.map","if(items.length>1 && items.some(matchesSeed))return items.map");
change("      return [];\n    };\n    void load().then(update", "      return direct;\n    };\n    void load().then(update");
change("function Sidebar({ view, onViewChange }) {",`const visibleLists=new WeakMap();
function visibleList(rows,live) {
 if(live)return rows;
 if(!visibleLists.has(rows))visibleLists.set(rows,filterLive(rows,false));
 return visibleLists.get(rows);
}
function Sidebar({ view, onViewChange }) {
  const includeConcerts=useStore(state=>state.config.allowLiveVersions);`);
change('playlist.tracks.length) })','visibleList(playlist.tracks,includeConcerts).length) })');
change('playlist.tracks.length + " " + pluralTracks(playlist.tracks.length)','visibleList(playlist.tracks,allowLive).length + " " + pluralTracks(visibleList(playlist.tracks,allowLive).length)');
change('useCollectionShuffle(playlist.id, filterLive(playlist.tracks, allowLive))','useCollectionShuffle(playlist.id, visibleList(playlist.tracks, allowLive))');
change('const durationMs = collectionDuration(tracks);','const durationMs = reactExports.useMemo(()=>collectionDuration(tracks),[tracks]);');
change("void load().then(update, () => update([]));",`void load().then(rows=>{
      update(rows);
      const seed=requestedAlbum.seedTrack;
      if(active && seed && rows[0]?.compilation?.id?.startsWith("dz-album:") && /^Various Artists$/i.test(rows[0].compilation.artist)){
        void api.getAlbumTracks({id:"credits",title:requestedAlbum.title,seedTrack:{id:seed.id}}).then(details=>{
          if(active && details.length===rows.length)update(details);
        }).catch(()=>{});
      }
    },()=>update([]));`);
let m=fs.readFileSync(main,"utf8");
const marker='async function loadMusicAlbumTracks(release) {';
if(!m.includes(marker))throw Error(marker);
m=m.replace(marker,`function loadMusicAlbumTracks(release){
 const {albumFromTrack,cachedRelease}=require("../release-cache.cjs");
 if(release.id==="credits")return require("../release-cache.cjs").credits(release);\n return cachedRelease(release,()=>release.id==="from-track"?albumFromTrack(release):readMusicAlbum(release));
}
async function readMusicAlbum(release) {`);
fs.writeFileSync(main,m);
fs.copyFileSync(path.join(__dirname,"release-cache.cjs"),path.join(path.dirname(main),"../release-cache.cjs"));
fs.writeFileSync(file,s);

change("function Results({ onOpenArtist, onOpenPlaylist, onOpenTrackArtist, onOpenCompilation }) {","function Results({ onOpenArtist, onOpenPlaylist, onOpenTrackArtist, onOpenCompilation }) {\n  const includeLiveLists=useStore(state=>state.config.allowLiveVersions);");
fs.writeFileSync(file,s.replaceAll("visibleList(playlist.tracks,allowLive).length","visibleList(playlist.tracks,includeLiveLists).length"));
