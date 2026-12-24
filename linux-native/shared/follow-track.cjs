const fs = require("node:fs");
function followDistance(top,bottom,box){
 const height=bottom-top, row=box.bottom-box.top;
 if(!(height>0&&row>0))return 0;
 const margin=height>=row*3?row*0.8:0;
 if(box.top>=top && box.bottom<=bottom-margin)return 0;
 return box.top-top-Math.min(2*row,Math.max(0,(height-row)*0.25));
}
function useFollowCurrentTrack() {
  const id = useStore(state => state.current?.id);
  const previous = reactExports.useRef(id);
  reactExports.useLayoutEffect(() => {
    if (previous.current === id) return;
    previous.current = id;
    if (id == null) return;
    const frame = requestAnimationFrame(() => {
      const row = document.querySelector(".content-scroll .track-list .track-row.current");
      const list = row?.closest(".content-scroll");
      if (!list?.clientHeight || !row.offsetHeight) return;
      const bounds = list.getBoundingClientRect();
      const scale = bounds.height / list.offsetHeight;
      if (!scale) return;
      const top = bounds.top + list.clientTop * scale;
      const bottom = top + list.clientHeight * scale;
      const box = row.getBoundingClientRect();
      const delta = followDistance(top,bottom,box);
      if (delta) list.scrollBy({
        top: delta / scale,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [id]);
}
const file = process.argv[2];
const source = fs.readFileSync(file, "utf8");
const marker = "function App() {";
if (!source.includes("function useFollowCurrentTrack()")) {
  if (source.split(marker).length !== 2) throw Error("Missing unique App entry");
  fs.writeFileSync(file, source.replace(marker, () => followDistance.toString()+"\n"+useFollowCurrentTrack.toString() + "\n" + marker + "\n  useFollowCurrentTrack();"));
}
