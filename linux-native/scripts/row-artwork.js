function LinuxTrackArtwork({track,index,card=false}) {
  const ref = reactExports.useRef(null);
  const [failed, setFailed] = reactExports.useState(false);
  reactExports.useLayoutEffect(() => {
    const node = ref.current;
    setFailed(false);
    const original = track.artwork;
    const id = track.youtubeId || /^yt:([\w-]{11})$/.exec(track.id || "")?.[1];
    const youtube = /^[\w-]{11}$/.test(id || "") ? "https://i.ytimg.com/vi/"+id+"/hqdefault.jpg" : "";
    const small = linuxArtwork(track,card?400:128,true).src;
    const sc = /^https:\/\/i\d+\.sndcdn\.com\//.test(original || "");
    const alt = sc ? original.replace(/-t500x500\.jpg$/, "-large.jpg") : "";
    const sources = [...new Set([small,original,alt,youtube].filter(Boolean))];
    if (original && /^https?:/.test(original)) sources.push(original);
    let timer, observer, attempt=0, disposed=false;
    function next() {
      if (disposed) return;
      clearTimeout(timer);
      const url=sources[attempt++];
      if (!url) {setFailed(true); return;}
      const image=new Image();
      image.alt="";
      image.style.cssText="display:block;width:100%;height:100%;object-fit:cover";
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
      timer=setTimeout(next,attempt===1?2500:4500);
      if(attempt===2 && /^https:/.test(original) && window.api?.coverBytes) {
        window.api.coverBytes(original).then(data=>{
          if(!disposed && token===attempt) image.src=data || url;
        },()=>{if(!disposed && token===attempt) image.src=url;});
      } else image.src=url;
    }
    if (index<40 || !window.IntersectionObserver) next();
    else {
      observer=new IntersectionObserver(entries=>{
        if(!disposed && !attempt && entries.some(e=>e.isIntersecting)){
          observer.disconnect();
          next();
        }
      },{rootMargin:card?"350px 0px":"700px 0px"});
      observer.observe(node);
    }
    return ()=>{disposed=true; clearTimeout(timer);observer?.disconnect();node.replaceChildren();};
  },[track.artwork,track.youtubeId,track.id,index<40,card]);
  return jsxRuntimeExports.jsxs(card?"span":"div",{className:card?"linux-card-image":"track-artwork",
    style:card?{position:"absolute",inset:0,display:"grid",placeItems:"center"}:{position:"relative"},children:[
    jsxRuntimeExports.jsx("span",{ref,style:{position:"absolute",inset:0}}),
    failed && jsxRuntimeExports.jsx(Music2,{size:card?26:20})
  ]});
}
