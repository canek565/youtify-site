const fs = require("node:fs");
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
      const delta = box.top < top ? box.top - top : box.bottom > bottom ? box.bottom - bottom : 0;
      if (delta) list.scrollBy({
        top: delta / scale + Math.sign(delta) * 12,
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
  fs.writeFileSync(file, source.replace(marker, () => useFollowCurrentTrack.toString() + "\n" + marker + "\n  useFollowCurrentTrack();"));
}
