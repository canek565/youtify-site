const fs=require("node:fs"),file=process.argv[2];
let s=fs.readFileSync(file,"utf8");
function PlayerCaption({className,children}){
 const box=reactExports.useRef(null);
 reactExports.useLayoutEffect(()=>{
   const viewport=box.current, line=viewport.firstElementChild;
   const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
   let animation,hover=false;
   function pause(){
     if(!animation)return;
     if(document.hidden || hover || viewport.contains(document.activeElement))animation.pause();
     else animation.play();
   }
   function enter(){hover=true;pause()}
   function leave(){hover=false;pause()}
   function measure(){
     animation?.cancel();
     animation=null;
     viewport.title=line.textContent;
     const distance=line.scrollWidth-viewport.clientWidth;
     if(distance<=1 || reduced.matches || !line.animate)return;
     animation=line.animate([
       {transform:"translateX(0)",offset:0},{transform:"translateX(0)",offset:0.18},
       {transform:"translateX(-"+distance+"px)",offset:0.88},
       {transform:"translateX(-"+distance+"px)",offset:1}
     ],{duration:Math.max(4600, distance*44),direction:"alternate",iterations:Infinity});
     pause();
   }
   const observer=new ResizeObserver(measure);
   observer.observe(line);observer.observe(viewport);
   const events=[[document,"visibilitychange",pause],[viewport,"mouseenter",enter],[viewport,"mouseleave",leave],
      [viewport,"focusin",pause],[viewport,"focusout",leave],[reduced,"change",measure]];
   for(const [target,event,fn] of events)target.addEventListener(event,fn);
   measure();
   return ()=>{
     observer.disconnect();animation?.cancel();
     for(const [target,event,fn] of events)target.removeEventListener(event,fn);
   };
 },[]);
 return jsxRuntimeExports.jsx("div",{className:className+" caption-window",ref:box,
   children:jsxRuntimeExports.jsx("div",{className:"caption-content",children})});
}
function change(a,b){if(s.split(a).length!==2)throw Error(a);s=s.replace(a,()=>b)}
const anchor="function performerNames(track,source){";
change(anchor,PlayerCaption.toString()+"\n"+anchor);
change('jsxRuntimeExports.jsx("span", { className: "player-title",','jsxRuntimeExports.jsx(PlayerCaption, { className: "player-title",');
change('jsxRuntimeExports.jsxs("div", { className: "player-track-credit",','jsxRuntimeExports.jsxs(PlayerCaption, { key:current.id,className: "player-track-credit",');
fs.writeFileSync(file,s);
