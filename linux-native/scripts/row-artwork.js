function LinuxTrackArtwork({track,index}) {
  const ref = reactExports.useRef(null);
  const [failed, setFailed] = reactExports.useState(false);
  reactExports.useLayoutEffect(() => {
    const node = ref.current;
    setFailed(false);
    const original = track.artwork;
    const id = track.youtubeId || /^yt:([\w-]{11})$/.exec(track.id || "")?.[1];
    const youtube = /^[\w-]{11}$/.test(id || "") ? "https://i.ytimg.com/vi/"+id+"/hqdefault.jpg" : "";
    const small = linuxArtwork(track,128,true).src;
    const sources = [...new Set([small,original,youtube].filter(Boolean))];
    if (original && /^https?:/.test(original)) sources.push(original);
    let timer, observer, attempt=0, disposed=false;
    function next() {
      if (disposed) return;
      clearTimeout(timer);
      const url=sources[attempt++];
      if (!url) {setFailed(true); return;}
      const image=new Image(42,42);
      image.alt="";
      image.style.cssText="display:block;width:42px;height:42px;object-fit:cover";
      const token=attempt;
      image.onload=()=>{
        if(disposed || token!==attempt) return;
        clearTimeout(timer);
        node.replaceChildren(image);
      };
      image.onerror=()=>{
        if(disposed || token!==attempt) return;
        clearTimeout(timer);
        timer=setTimeout(next, sources[attempt]===url ? 450 : 0);
      };
      timer=setTimeout(next,3500);
      image.src=url;
    }
    if (index<40 || !window.IntersectionObserver) next();
    else {
      observer=new IntersectionObserver(entries=>{
        if(!disposed && !attempt && entries.some(e=>e.isIntersecting)){
          observer.disconnect();
          next();
        }
      },{rootMargin:"700px 0px"});
      observer.observe(node);
    }
    return ()=>{disposed=true; clearTimeout(timer);observer?.disconnect();node.replaceChildren();};
  },[track.artwork,track.youtubeId,track.id,index<40]);
  return jsxRuntimeExports.jsxs("div",{className:"track-artwork",style:{position:"relative"},children:[
    jsxRuntimeExports.jsx("span",{ref,style:{position:"absolute",inset:0}}),
    failed && jsxRuntimeExports.jsx(Music2,{size:20})
  ]});
}
