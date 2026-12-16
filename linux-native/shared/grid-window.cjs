const fs=require('fs');
const file=process.argv[2];
let s=fs.readFileSync(file,'utf8');
function edit(a,b){
 if(s.split(a).length!==2)throw Error(a);
 s=s.replace(a,()=>b);
}
// Fan out only actual library/player changes to React. Clock subscribers
// continue using the original API, including seek and source transitions.
edit('const useBoundStore = (selector) => useStore$1(api2, selector);',`
  const views=new Set();
  const ui={...api2,subscribe(fn){views.add(fn);return ()=>views.delete(fn)}};
  api2.subscribe((next,prev)=>{
    if(next.progress!==prev.progress){
      let changed=false;
      for(const key in next)if(key!=="progress" && next[key]!==prev[key]){changed=true;break}
      if(!changed && Object.keys(next).length===Object.keys(prev).length)return;
    }
    views.forEach(fn=>fn());
  });
  const useBoundStore = selector => useStore$1(ui,selector);`);
edit('const progress = useStore(state => lyricsOpen ? state.progress : 0);','const progress = useStore$1(useStore,state => lyricsOpen ? state.progress : 0);');
const card='function TrackCard(';
edit(card,`function SearchGrid({tracks,onOpenTrackArtist,allowExplicitLive}){
  const root=reactExports.useRef(null);
  const [batch,setBatch]=reactExports.useState(12);
  const [visible,setVisible]=reactExports.useState(()=>tracks.length>=36 && playbackEngine()?.grid_batch && typeof ResizeObserver!=="undefined" ? Array.from({length:Math.ceil(tracks.length/12)},(_,i)=>i?640:0):null);
  reactExports.useLayoutEffect(()=>{
    const grid=root.current, engine=playbackEngine();
    if(!grid||!engine?.grid_batch||typeof ResizeObserver==="undefined"||tracks.length<36){
      setVisible(null);return;
    }
    let frame=0;
    const measure=()=>{
      frame=0;
      const style=getComputedStyle(grid);
      const columns=style.gridTemplateColumns.trim().split(/\\s+/);
      const width=parseFloat(columns[0]);
      if(!width)return;
      const step=engine.grid_batch(columns.length,innerHeight,width);
      if(step!==batch){setVisible(Array.from({length:Math.ceil(tracks.length/step)},(_,i)=>i?640:0));setBatch(step);return;}
      const gap=parseFloat(style.rowGap)||0;
      const next=[];
      for(const el of grid.children){
        const rect=el.getBoundingClientRect();
        const mounted=el.childElementCount>0;
        const keep=engine.grid_resident(rect.top,rect.height,innerHeight,mounted,el.contains(document.activeElement));
        const length=Math.min(batch,tracks.length-next.length*batch);
        const known=mounted || el.dataset.width===String(width) && el.dataset.length===String(length);next.push(keep?0:known?rect.height:engine.grid_extent(length,columns.length,width+104,gap));el.dataset.width=String(width);el.dataset.length=String(length);
      }
      setVisible(old=>old&&old.length===next.length&&old.every((h,i)=>h===next[i])?old:next);
    };
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure)};
    const observer=new ResizeObserver(schedule);
    observer.observe(grid);
    window.addEventListener("scroll",schedule,true);
    window.addEventListener("resize",schedule);
    measure();
    return ()=>{observer.disconnect();cancelAnimationFrame(frame);window.removeEventListener("scroll",schedule,true);window.removeEventListener("resize",schedule)};
  },[tracks.length,batch]);
  const groups=[];
  for(let i=0;i<tracks.length;i+=batch){
    const h=visible?.[groups.length];
    groups.push(jsxRuntimeExports.jsx("div",{style:{gridColumn:"1 / -1",display:"grid",gridTemplateColumns:"inherit",gap:"inherit",height:h||undefined},
      children:h?null:tracks.slice(i,i+batch).map(track=>jsxRuntimeExports.jsx(TrackCard,{track,onOpenTrackArtist,allowExplicitLive},track.id))},i));
  }
  return jsxRuntimeExports.jsx("div",{className:"track-grid",ref:root,children:groups});
}
`+card);
const grid=s.match(/jsxRuntimeExports\.jsx\("div", \{ className: "track-grid", children: filtered\.map[^\n]+/);
if(!grid||!grid[0].includes('TrackCard'))throw Error("missing grid");
edit(grid[0].trimEnd(),'jsxRuntimeExports.jsx(SearchGrid,{tracks:filtered,onOpenTrackArtist,allowExplicitLive:searchRequestsLive(submitted)})');
fs.writeFileSync(file,s);
