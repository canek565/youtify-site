import { playbackEngine, lyricWakeup, lyricScroll, cachedLyrics, trimLyrics, vocalAnchor, lyricClock, musicTimeline, timedLineIndex, lyricCandidates, lyricFormat, lyricQueries, parseLrcRows } from "./track-ranker.js";

if(typeof document!=="undefined")document.addEventListener("visibilitychange",()=>{if(document.hidden)trimLyrics()});

export function parseSyncedLyrics(lrc) {
  if (typeof lrc !== "string") return [];
  const offset = -Number(lrc.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1] ?? 0) / 1000;
  if (/<\d+:[0-5]\d(?:\.\d+)?>/.test(lrc)) return stampedRows(lrc,offset);
  const parsed = parseLrcRows(lrc, offset);
  if (parsed) return parsed.some(line => line.text) ? parsed : [];
  const lines = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const stamps = raw.match(/^(?:\[\d+:[0-5]\d(?:\.\d+)?\])+/)?.[0];
    if (!stamps) continue;
    const text = raw.slice(stamps.length).trim();
    for (const match of stamps.matchAll(/\[(\d+):([0-5]\d(?:\.\d+)?)\]/g)) {
      const time = Math.max(0, Number(match[1]) * 60 + Number(match[2]) + offset);
      if (Number.isFinite(time)) lines.push({ time, text });
    }
  }
  return lines.some(line => line.text) ? lines.sort((a, b) => a.time - b.time) : [];
}

export function activeLyricLine(lines, progress) {
  return timedLineIndex(lines, progress);
}

function normal(value) {
  return String(value ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "");
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();
function lyricField(value, artist) {
  const engine = playbackEngine();
  if (!engine?.lyric_field) return null;
  const bytes = encoder.encode(String(value ?? ""));
  if (!bytes.length) return "";
  const ptr = engine.lyric_input(bytes.length);
  if (!ptr) return null;
  new Uint8Array(engine.memory.buffer, ptr, bytes.length).set(bytes);
  const size = engine.lyric_field(artist);
  return decoder.decode(new Uint8Array(engine.memory.buffer, ptr, size));
}
function mainArtist(value) {
  const parsed = lyricField(value, true);
  if (parsed !== null) return parsed;
  return String(value ?? "").split(/\s+(?:feat\.?|ft\.?|featuring|with)\s+|\s*[;,]\s*|\s+(?:&|×|x)\s+/iu)[0].trim();
}

function cleanTitle(value, artist) {
  const words = String(value ?? "").trim().split(/\s+[-–—]\s+/);
  if (words.length > 1 && normal(words[0]) === normal(artist)) words.shift();
  const parsed = lyricField(words.join(" - "), false);
  if (parsed !== null) return parsed;
  const label = /^(?:official(?:\s+(?:music|hd|4k|uhd|1080p))*\s+(?:audio|video|visualizer)(?:\s+(?:hd|4k|uhd|1080p))?|lyrics?|lyric video|visualizer|audio|music video|remaster(?:ed)?(?:\s+\d{4})?|\d{4}\s+remaster(?:ed)?|(?:album|single|radio)\s+(?:edit|version|mix)|feat\.?\s+.+|ft\.?\s+.+|featuring\s+.+)$/iu;
  let title = words.join(" - ");
  let previous;
  do {
    previous = title;
    title = title.replace(/\s*(?:\(([^()]*)\)|\[([^\[\]]*)\]|\s[-–—|]\s([^|]+))\s*$/u,
      (whole, round, square, suffix) => label.test((round ?? square ?? suffix).trim()) ? "" : whole).trim();
  } while (title !== previous);
  return title.replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.+$/iu, "").trim();
}

function equivalent(left, right) {
  const key = normal(left);
  if (!key) return false;
  const other = normal(right);
  if (key === other) return true;
  if (!/\p{Script=Latin}/u.test(key + other)) return false;
  const fold = value => value.normalize("NFD").replace(/(\p{Script=Latin})\p{M}+/gu, "$1");
  return fold(key) === fold(other);
}

export function selectLyrics(records, title, artist, album, duration, credits = []) {
  if (!Array.isArray(records) || !normal(title) || !normal(artist)) return { status: "missing" };
  const primary = credits[0] || mainArtist(artist);
  const clean = cleanTitle(title, primary);
  const albumKey = normal(album);
  const matches = [];
  for (const record of records) {
    if (!record) continue;
    const name = record.trackName ?? record.name;
    const exactTitle = equivalent(name, title);
    const exactArtist = equivalent(record.artistName, artist);
    const cleaned = !exactTitle && equivalent(cleanTitle(name,primary),clean);
    const lead = !exactArtist && equivalent(mainArtist(record.artistName),primary);
    const synced = Boolean(record.syncedLyrics?.trim?.());
    const plainText = Boolean(record.plainLyrics?.trim?.());
    const instrumentalOnly = record.instrumental === true;
    const identity = playbackEngine()?.lyric_identity?.(exactTitle,cleaned,exactArtist,lead,synced,plainText,instrumentalOnly);
    const bits = identity == null ? (exactTitle ? 1 : cleaned ? 2 : 0) | (exactArtist ? 4 : lead ? 8 : 0) : identity & 15;
    const flags = identity == null ? Number(synced) | Number(plainText)<<1 | Number(instrumentalOnly)<<2 : identity >> 4;
    matches.push({record,bits,flags,length:Number(record.duration),
      album:Boolean(albumKey && normal(record.albumName)===albumKey)});
  }
  let plain,previous=0,instrumental=false;
  for(const {record,mode} of lyricCandidates(matches,duration)){
    const lines=mode===1?[]:parseSyncedLyrics(record.syncedLyrics);
    const longest=lines.reduce((max,line)=>Math.max(max,line.text.length),0);
    const raw=record.plainLyrics?.trim?.();
    const choice=lyricFormat(mode,longest,lines.length>0,Boolean(raw||lines.some(line=>line.text)),previous);
    if(choice===3)return {status:"synced",lines,reference:Number(record.duration)};
    if(choice===1)instrumental=true;
    if(choice===2){
      const text=raw||lines.map(line=>line.text).filter(Boolean).join("\n");
      plain={status:"plain",text};
      previous=text.split("\n").some(s=>s.length>180)?2:1;
    }
  }
  return plain || { status: instrumental ? "instrumental" : "missing" };
}

export async function fetchLyrics(title, artist, album, duration, signal, credits = []) {
  const key = JSON.stringify(["words1",title, artist, album, duration, credits]);
  const hit=cachedLyrics(key); if(hit)return hit;
  const primary = credits[0] || mainArtist(artist);
  const clean = cleanTitle(title, primary);
  const records = [];
  const searches = lyricQueries(title,artist,clean,primary);
  let result = { status: "missing" };
  let failed = false;
  for (const parameters of searches) {
    try {
      signal.throwIfAborted();
      const response = await window.api.searchLyrics(parameters);
      signal.throwIfAborted();
      if (response.status === "limited") { failed = true; break; }
      if (response.status === "missing") continue;
      if (response.status !== "ok") { failed = true; continue; }
      if (Array.isArray(response.records)) records.push(...response.records);
      result = selectLyrics(records, title, artist, album, duration, credits);
      if (result.status === "synced") break;
    } catch (error) {
      if (signal.aborted) throw error;
      failed = true;
    }
  }
  if (result.status === "missing" && failed) throw new Error("Lyrics service unavailable");
  if (result.status !== "missing") {

    cachedLyrics(key,result);
  }
  return result;
}

const messages = {
  loading: "Загружаем текст…",
  missing: "Текст для этой записи не найден",
  instrumental: "Инструментальный трек",
  error: "Не удалось загрузить текст"
};

export function useLyricsDisplay(React) {
  const { useCallback, useEffect, useRef, useState } = React;
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const fullscreenShell = useRef(null);
  const collapse = useCallback(() => {
    const shell = fullscreenShell.current;
    fullscreenShell.current = null;
    setExpanded(false);
    if (shell && document.fullscreenElement === shell) void document.exitFullscreen().catch(() => {});
  }, []);
  const close = useCallback(() => { collapse(); setOpen(false); }, [collapse]);
  useEffect(() => {
    const changed = () => {
      if (fullscreenShell.current && document.fullscreenElement !== fullscreenShell.current) collapse();
    };
    document.addEventListener("fullscreenchange", changed);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      const shell = fullscreenShell.current;
      fullscreenShell.current = null;
      if (shell && document.fullscreenElement === shell) void document.exitFullscreen().catch(() => {});
    };
  }, [collapse]);
  const toggleExpanded = event => {
    if (expanded) { collapse(); return; }
    setExpanded(true);
    const shell = event.currentTarget.closest(".app-shell");
    if (!document.fullscreenElement && shell?.requestFullscreen) {
      fullscreenShell.current = shell;
      void shell.requestFullscreen().then(() => {
        if (fullscreenShell.current !== shell && document.fullscreenElement === shell) {
          void document.exitFullscreen().catch(() => {});
        }
      }).catch(() => {
        if (fullscreenShell.current === shell) fullscreenShell.current = null;
      });
    }
  };
  return { open, expanded, show: () => setOpen(true), close, collapse, toggleExpanded };
}

const recognitionLabels={
  en:["Recognize locally · Whisper (model download on first use)","Listening for words…","Install FFmpeg and Whisper to recognize lyrics locally.","No words recognized","Automatic transcription","Another track is being processed"],
  ru:["Распознать на устройстве · Whisper (при первом запуске загрузится модель)","Распознаём слова…","Для распознавания установи FFmpeg и Whisper.","Не удалось распознать слова","Автоматическая расшифровка","Уже обрабатывается другой трек"],
  uk:["Розпізнати на пристрої · Whisper (модель завантажиться під час першого запуску)","Розпізнаємо слова…","Встанови FFmpeg і Whisper для розпізнавання.","Не вдалося розпізнати слова","Автоматична транскрипція","Обробляється інший трек"],
  de:["Lokal erkennen · Whisper (Modell wird beim ersten Start geladen)","Text wird erkannt…","Installiere FFmpeg und Whisper zur Texterkennung.","Keine Wörter erkannt","Automatische Transkription","Ein anderer Titel wird verarbeitet"],
  es:["Reconocer localmente · Whisper (descarga inicial del modelo)","Reconociendo palabras…","Instala FFmpeg y Whisper para reconocer la letra.","No se reconocieron palabras","Transcripción automática","Se está procesando otra canción"],
  pl:["Rozpoznaj lokalnie · Whisper (model pobierany przy pierwszym użyciu)","Rozpoznawanie słów…","Zainstaluj FFmpeg i Whisper, aby rozpoznawać tekst.","Nie rozpoznano słów","Automatyczna transkrypcja","Trwa przetwarzanie innego utworu"]
};

export function withMusicNotes(lines, duration, scale=1) {
  const isNote=text=>!text.trim() || /^(?:[♪♫♬]+|\[?(?:instrumental|music|solo|проигрыш)\]?)$/i.test(text.trim());
  const timeline=!lines.some(l=>l.words)&&musicTimeline(lines,duration,isNote,scale);
  if(timeline)return timeline;
  if(scale!==1)lines=lines.map(line=>({...line,time:line.time*scale,...(line.end?{end:line.end*scale}:{})}));
  const out=[];
  const note=time=>{if(!out.at(-1)?.note)out.push({time,text:"♪",note:true});};
  if(lines[0]?.time>=2)note(0);
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    const next=lines[i+1]?.time ?? duration;
    if(isNote(line.text)){
      if(next-line.time>=1 || !next)note(line.time);
      continue;
    }
    out.push(line);
    if(line.words&&!line.end)continue;
    const end=line.end>line.time ? line.end : line.time+Math.min(8,Math.max(4,line.text.length/7));
    if(next-end>=(line.end?2:4))note(end);
  }
  return out;
}

export function lyricScale(reference,duration){
  return lyricClock.scale(reference,duration);
}
export function LyricsPanel({ React, JSX, track, progress, seek, display, tr, language, stream }) {
  const labels=recognitionLabels[language]||recognitionLabels.en;

  const { useEffect, useRef, useState } = React;
  const [result, setResult] = useState({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const viewport = useRef(null);
  useEffect(()=>()=>trimLyrics(),[]);
  const { expanded, close, collapse, toggleExpanded } = display;
  const expandLabel = tr(expanded ? "Свернуть текст" : "Текст на весь экран");
  const [media,setMedia]=useState(null);
  useEffect(()=>{
    if(!stream)return;
    const audio=Array.from(document.querySelectorAll("audio")).find(a=>a.currentSrc===stream||a.src===stream);
    if(!audio)return;
    const measure=()=>setMedia({stream,duration:audio.duration});
    measure();
    audio.addEventListener("durationchange",measure);
    return ()=>audio.removeEventListener("durationchange",measure);
  },[stream]);
  const duration=stream && media?.stream===stream && Number.isFinite(media.duration) && media.duration>0 ? media.duration : track.durationMs/1000;
  const groups=React.useMemo(()=>result.status==="synced"?lyricSections(result.lines,duration):[],[result,duration]);
  const segmented=groups.length>1;
  const [anchor,setAnchor]=useState(null);
  useEffect(()=>{
    const plain=result.status==="plain";
    if(!stream||(!plain&&result.status!=="synced")||result.automatic||!plain&&result.lines.every(l=>l.words||!l.text||l.note)||!window.api.transcribeLyrics)return;
    let cancelled=false,timer,busy=0,retries=0;
    function retry(){
      // The backend retains a failed job for five seconds.
      if(!cancelled&&retries++<2)timer=setTimeout(()=>scan("anchor"),5250);
    }
    let full=plain,firstMatch=null,sections={};
    async function scan(start){
      try{
        const data=await window.api.transcribeLyrics({stream,start:full?start.replace("anchor","words"):start});
        if(cancelled)return;
        if(data?.status==="busy"&&busy++<100){
          timer=setTimeout(()=>scan("anchor"),1200);
          return;
        }
        if(data?.status==="scanning"){
          timer=setTimeout(()=>scan("anchor-poll"),750);
          return;
        }
        if(!data||data.status==="failed"){retry();return}
        if(data.status!=="words")return;
        retries=0;
        busy=0;
        if(plain){
          const lines=timePlainLyrics(result.text,data.lines);
          if(lines)setResult(old=>old===result?{status:"synced",automatic:true,lines}:old);
          return;
        }
        if(segmented){
          sections={...sections,...sectionMatches(groups,data.lines)};
          setAnchor({stream,result,sections,heard:data.lines});
        }else{
        // Embedded timestamps already use the audio clock.
        const match=result.lines.some(l=>l.words)?null:
          (firstMatch??vocalAnchor(withMusicNotes(result.lines,0),data.lines));
        if(!full)firstMatch=match;
        const aligned=followVocals(result.lines,data.lines,match);
        if(match||aligned.some((l,i)=>l.words||l.time!==result.lines[i].time))setAnchor({...match,aligned,stream,result});
        }
        if(!full && result.lines.some(l=>!l.note&&l.text&&l.time>=Math.min(70,(data.lines.at(-1)?.time??0)+4))){
          full=true;
          timer=setTimeout(()=>scan("anchor"),500);
        }
      }catch{retry()}
    }
    timer=setTimeout(()=>scan("anchor"),450);
    return ()=>{
      cancelled=true;clearTimeout(timer);
      window.api.transcribeLyrics({stream,start:"cancel-auto"}).catch(()=>{});
    };
  },[stream,result,groups]);
  const vocal=anchor?.stream===stream&&anchor?.result===result?anchor:null;
  const scale=vocal?.scale??1;
  const automatic=vocal?.offset??0;
  const offsetKey=JSON.stringify(["lyrics-adjustment",localStorage.getItem("youtify-active-profile"),track.id,track.durationMs]);
  const localKey=offsetKey+":sections";
  function loadTiming(){
    let edits={};
    try{
      const saved=JSON.parse(localStorage.getItem(localKey)||"{}");
      for(const [k,v] of Object.entries(saved))if(Number.isFinite(v)&&Math.abs(v)<=15)edits[k]=v;
    }catch{}
    return {key:offsetKey,legacy:lyricClock.offset(Number(localStorage.getItem(offsetKey))),edits};
  }
  const [stored,setStored]=useState(loadTiming);
  const settings=React.useMemo(()=>stored.key===offsetKey?stored:loadTiming(),[stored,offsetKey]);
  const offset=segmented?0:automatic+settings.legacy;
  const timed=React.useMemo(()=>{
    if(result.status!=="synced")return [];
    if(segmented)return sectionTimeline(groups,vocal?.sections??{},vocal?.heard,settings.legacy,settings.edits);
    return withMusicNotes(vocal?.aligned??result.lines,duration,scale);
  },[result,duration,scale,vocal,groups,settings,segmented]);
  function adjust(value){
    if(segmented&&section){
      const edits={...settings.edits};
      if(value==null)delete edits[section.section];
      else edits[section.section]=Math.max(-15,Math.min(15,value));
      setStored({...settings,edits});
      try{localStorage.setItem(localKey,JSON.stringify(edits))}catch{}
      return;
    }
    const legacy=lyricClock.offset(value);
    setStored({...settings,legacy});
    try{if(legacy)localStorage.setItem(offsetKey,String(legacy));else localStorage.removeItem(offsetKey)}catch{}
  }
  const [lineIndex,setLineIndex]=useState(null);
  useEffect(()=>{
    if(!stream||!timed.length){setLineIndex(null);return}
    const audio=Array.from(document.querySelectorAll("audio")).find(a=>a.currentSrc===stream||a.src===stream)
      ||Array.from(document.querySelectorAll("audio")).find(a=>!a.paused);
    if(!audio){setLineIndex(null);return}
    let timer,last=-2;
    function sync(event){
      if(document.hidden||!audio.currentSrc){
        clearTimeout(timer);timer=undefined;last=-2;setLineIndex(null);return;
      }
      const running=!audio.paused&&!audio.seeking&&audio.readyState>=2&&event?.type!=="waiting";
      const plan=lyricWakeup(timed,audio.currentTime-offset,audio.playbackRate,running,last,
        timer!==undefined&&event?.type==="timeupdate");
      if(plan<0)return;
      clearTimeout(timer);timer=undefined;
      const index=Math.floor(plan/2048)-1;
      if(index!==last){last=index;setLineIndex(index);}
      const delay=plan%2048;
      if(delay)timer=setTimeout(sync,delay);
    }
    const events=["playing","pause","seeking","seeked","ratechange","waiting","timeupdate"];
    events.forEach(e=>audio.addEventListener(e,sync));
    document.addEventListener("visibilitychange",sync);
    sync();
    return ()=>{clearTimeout(timer);events.forEach(e=>audio.removeEventListener(e,sync));document.removeEventListener("visibilitychange",sync)};
  },[stream,timed,offset]);
  const rawCorrection=lyricClock.correction(progress,offset,scale);

  const active=result.status==="synced"?(lineIndex??activeLyricLine(timed,progress-offset)):-1;
  const section=segmented?(timed[active]??timed[0]):null;
  const manual=section?section.delta:settings.legacy;
  const correction=section?section.delta:Math.abs(rawCorrection)<0.005?0:rawCorrection;
  const [scan,setScan]=useState(false);
  useEffect(()=>{setScan(false);},[stream,track.id]);
  useEffect(()=>{
    if(!scan||!stream)return;
    let stopped=false,timer;
    async function check(start){
      const data=await window.api.transcribeLyrics({stream,start}).catch(()=>({status:"failed"}));
      if(stopped)return;
      if(data?.status==="scanning")timer=setTimeout(()=>check(false),900);
      else {setResult(data||{status:"failed"});setScan(false);}
    }
    check(true);
    return ()=>{stopped=true;clearTimeout(timer);};
  },[scan,stream,track.id]);
  const { title, artist, album, durationMs } = track;
  const creditKey=JSON.stringify(track.artistNames??[]);
  const credits=React.useMemo(()=>JSON.parse(creditKey),[creditKey]);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
      setResult({ status: "error" });
    }, 10_000);
    setResult({ status: "loading" });
    fetchLyrics(title, artist, album, Math.round(durationMs / 1000) || 0, controller.signal, credits)
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(() => { if (!controller.signal.aborted) setResult({ status: "error" }); })
      .finally(() => clearTimeout(timeout));
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [title, artist, album, durationMs, credits, attempt, stream]);
  const jump=useRef(null);
  React.useLayoutEffect(()=>{jump.current=time=>seek(lyricClock.seek(time,offset));},[seek,offset]);
  const staticRows=React.useMemo(()=>timed.map((line,index)=>line.text
    ? JSX.jsx("button",{type:"button",className:line.note?"lyrics-line lyrics-note":"lyrics-line",style:line.text.includes("\n")?{whiteSpace:"pre-line"}:undefined,
      onClick:()=>jump.current(line.time),children:line.text},index)
    : JSX.jsx("div",{className:"lyrics-gap"},index)),[timed]);
  const lineElements=React.useMemo(()=>{
    const line=timed[active];
    if(!line?.words||!line.text||line.note)return staticRows;
    const rows=staticRows.slice();
    rows[active]=JSX.jsx("button",{type:"button",className:"lyrics-line",
      onClick:()=>jump.current(line.time),children:JSX.jsx(WordLine,{React,JSX,line,stream,offset,scale})},active);
    return rows;
  },[staticRows,timed,active,stream,offset,scale]);
  const highlighted=useRef(null);
  React.useLayoutEffect(()=>{
    const container=viewport.current;
    if(!container)return;
    const row=active>=0?container.children[active]:null;
    if(highlighted.current!==row){
      highlighted.current?.removeAttribute("aria-current");
      row?.setAttribute("aria-current","true");
      highlighted.current=row;
    }
    if (!row) {
      if (active === -1) container.scrollTop = 0;
      return;
    }
    const top = row.getBoundingClientRect().top - container.getBoundingClientRect().top;
    container.scrollTo({ top: lyricScroll(top,container.clientHeight,row.offsetHeight,container.scrollTop),
      behavior: document.documentElement.classList.contains("no-motion") || matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [active, result, expanded, timed]);
  useEffect(() => {
    const keyboard = event => {
      if (event.key === "Escape" && !event.defaultPrevented && !document.fullscreenElement) {
        if (expanded) collapse();
        else close();
      }
    };
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, [expanded, collapse, close]);
  return JSX.jsxs("section", { className: expanded ? "lyrics-panel lyrics-expanded" : "lyrics-panel", "aria-label": tr("Текст песни"), children: [
    JSX.jsxs("header", { className: "lyrics-header", children: [
      JSX.jsxs("div", { children: [JSX.jsx("strong", { children: title }), JSX.jsx("small", { children: result.automatic ? artist+" · "+labels[4] : artist })] }),
      JSX.jsxs("div", { className: "lyrics-actions", children: [
        result.status==="synced" && [-1,0,1].map(step=>{
          const labels=({ru:["Раньше","Сбросить","Позже"],uk:["Раніше","Скинути","Пізніше"],fr:["Avancer","Réinitialiser","Retarder"],it:["Anticipa","Ripristina","Ritarda"],pl:["Wcześniej","Resetuj","Później"],de:["Früher","Zurücksetzen","Später"],es:["Antes","Restablecer","Después"]})[language]||["Earlier","Reset","Later"];
          return JSX.jsx("button",{type:"button",title:labels[step+1],"aria-label":labels[step+1],style:{color:"inherit",padding:3,fontSize:13},onClick:()=>adjust(step?manual+step*0.25:segmented?null:0),children:step<0?"−":step>0?"+":((section?!section.manualSection:manual===0)?"Auto ":"")+(correction>0?"+":"")+correction.toFixed(2)+" s"},step)
        }),
        JSX.jsx("button", { type: "button", className: "icon-button lyrics-expand", title: expandLabel,
          "aria-label": expandLabel, "aria-pressed": expanded, onClick: toggleExpanded, children:
          JSX.jsx("svg", { viewBox: "0 0 24 24", width: 16, height: 16, fill: "none", stroke: "currentColor", strokeWidth: 1.8,
            strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children:
            JSX.jsx("path", { d: expanded
              ? "M8 3v5H3m13-5v5h5M3 16h5v5m13-5h-5v5"
              : "M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" }) })
        }),
        JSX.jsx("button", { type: "button", className: "icon-button", "aria-label": tr("Закрыть"), onClick: close, children: "×" })
      ] })
    ] }),
    JSX.jsx("div", { className: "lyrics-scroll", ref: viewport, children:
      result.status === "synced" ? lineElements
        : result.status === "plain" ? result.text.split(/\r?\n/).map((text,i)=>JSX.jsx("div",{className:"lyrics-line",children:text||" "},i))
        : JSX.jsxs("div", { className: "lyrics-status", role: "status", children: [
          scan ? labels[1] : result.status==="tools"?labels[2]:result.status==="failed"?labels[3]:result.status==="busy"?labels[5]:result.status==="instrumental"?"♪ "+tr(messages.instrumental):tr(messages[result.status]),
          !scan && stream && ["error","missing","failed","busy","tools"].includes(result.status) && JSX.jsx("button",{type:"button",className:"secondary-button",onClick:()=>setScan(true),children:labels[0]}),
          !scan && result.status === "error" && JSX.jsx("button", { type: "button", className: "secondary-button",
            onClick: () => setAttempt(value => value + 1), children: tr("Повторить загрузку") })
        ] })
    })
  ] });
}

function stampedRows(lrc,offset){
  const rows=[];
  for(const raw of lrc.split(/\r?\n/)){
    const prefix=raw.match(/^(?:\[\d+:[0-5]\d(?:\.\d+)?\])+/)?.[0];
    if(!prefix)continue;
    const stamps=Array.from(prefix.matchAll(/\[(\d+):([\d.]+)\]/g),m=>60*Number(m[1])+Number(m[2]));
    const body=raw.slice(prefix.length).trim();
    const marks=[...body.matchAll(/<(\d+):([0-5]\d(?:\.\d+)?)>/g)];
    for(const base of stamps){
      const time=Math.max(0,base+offset);
      if(!marks.length){rows.push({time,text:body});continue}
      const words=[];
      if(marks[0].index)words.push({time,text:body.slice(0,marks[0].index)});
      let end;
      marks.forEach((m,i)=>{
        const t=Math.max(0,60*Number(m[1])+Number(m[2])+offset+(base-stamps[0]));
        const text=body.slice(m.index+m[0].length,marks[i+1]?.index??body.length);
        if(text)words.push({time:t,text});
        else if(i===marks.length-1)end=t;
      });
      const text=words.map(w=>w.text).join("");
      if(!words.length||words.some((w,i)=>!Number.isFinite(w.time)||(i&&w.time<words[i-1].time))){
        rows.push({time,text});continue;
      }
      rows.push({time:words[0].time,text,words,...(end>words.at(-1).time?{end}:{})});
    }
  }
  return rows.some(r=>r.text)?rows.sort((a,b)=>a.time-b.time):[];
}

export function alignWords(lines,heard,match){
  const engine=playbackEngine();
  if(!engine?.prepare_song_words)return alignWordsFallback(lines,heard,match);
  const scale=match?.scale??1,offset=match?.offset??0;
  const ids=new Map(),tokens=[];
  for(const row of heard){
    if(!Number.isFinite(row.time))continue;
    const key=normal(row.text).replaceAll("ё","е");
    if(!key)continue;
    if(!ids.has(key))ids.set(key,ids.size+1);
    tokens.push(ids.get(key),row.time,row.end??NaN);
  }
  let width=0;
  const rows=lines.map(line=>{
    if(!line.text||line.note||line.words)return null;
    const parts=line.text.match(/\S+\s*/gu)||[];
    width=Math.max(width,parts.length);
    return parts;
  });
  if(width<2||tokens.length<6)return lines;
  const ptr=engine.prepare_song_words(tokens.length/3,width);
  if(!ptr)return alignWordsFallback(lines,heard,match);
  try{
    new Float64Array(engine.memory.buffer,ptr,tokens.length).set(tokens);
    const rowPtr=ptr+tokens.length*8;
    return lines.map((line,i)=>{
      const parts=rows[i];
      if(!parts||parts.length<2)return line;
      const n=parts.length;
      const keys=new Float64Array(engine.memory.buffer,rowPtr,n);
      for(let j=0;j<n;j++)keys[j]=ids.get(normal(parts[j]).replaceAll("ё","е"))??0;
      if(!engine.match_song_line(n,line.time,lines[i-1]?.time??-Infinity,
        lines[i+1]?.time??Infinity,scale,offset))return line;
      const times=new Float64Array(engine.memory.buffer,rowPtr,2*n+2);
      const words=parts.map((text,j)=>{
        if(!Number.isFinite(times[j]))return {text};
        const end=times[n+2+j];
        return Number.isFinite(end)?{text,time:times[j],end}:{text,time:times[j]};
      });
      return {...line,time:times[n],words,...(Number.isFinite(times[n+1])?{end:times[n+1]}:{})};
    });
  }finally{engine.release_song_words()}
}
function alignWordsFallback(lines,heard,match){
  const scale=match?.scale??1,offset=match?.offset??0;
  const tokens=[],positions=new Map();
  for(const row of heard){
    if(!Number.isFinite(row.time))continue;
    const key=normal(row.text);
    if(!key)continue;
    if(!positions.has(key))positions.set(key,[]);
    positions.get(key).push(tokens.length);
    tokens.push({key,time:row.time,end:row.end});
  }
  let cursor=0;
  return lines.map((line,i)=>{
    if(!line.text||line.note||line.words)return line;
    const parts=line.text.match(/\S+\s*/gu)||[],keys=parts.map(normal);
    const expected=line.time*scale+offset;
    const words=parts.map(text=>({text}));
    let next=cursor,hits=0;
    for(let j=0;j<keys.length;j++){
      let best=-1,length=0,distance=Infinity;
      for(const k of positions.get(keys[j])||[]){
        if(k<next)continue;
        const delta=tokens[k].time-expected;
        if(delta< -2 || delta>12 || (!j&&delta>2))continue;
        let n=0;
        while(j+n<keys.length && tokens[k+n]?.key===keys[j+n] &&
          (!n || (tokens[k+n].time>=tokens[k+n-1].time && tokens[k+n].time-tokens[k+n-1].time<=3.5)))n++;
        if(n>length || (n===length && Math.abs(delta)<distance)){
          best=k;length=n;distance=Math.abs(delta);
        }
      }
      if(length<2)continue;
      for(let h=0;h<length;h++)words[j+h].time=(tokens[best+h].time-offset)/scale;
      hits+=length;next=best+length;j+=length-1;
    }
    if(hits<2)return line;
    const time=words[0].time??line.time;
    const last=words.findLast(w=>w.time!=null).time;
    if(time<0 || time<=(lines[i-1]?.time??-Infinity) || last>=(lines[i+1]?.time??Infinity))return line;
    cursor=next;
    const end=tokens[next-1].end;
    if(words.at(-1).time!=null && Number.isFinite(end) && end>tokens[next-1].time)
      return {...line,time,words,end:(end-offset)/scale};
    return {...line,time,words};
  });
}

function WordLine({React,JSX,line,stream,offset,scale}){
  const [index,setIndex]=React.useState(-1);
  React.useEffect(()=>{
    const audio=Array.from(document.querySelectorAll("audio")).find(a=>a.currentSrc===stream||a.src===stream);
    if(!audio)return;
    let timer;
    function update(){
      clearTimeout(timer);
      if(document.hidden)return;
      const now=audio.currentTime-offset;
      let at=-1,next=Infinity;
      for(const [i,w] of line.words.entries()){
        if(w.time==null)continue;
        const t=w.time*scale;
        if(t>now){next=Math.min(next,t);break}
        at=i;
        if(w.end!=null){const end=w.end*scale;if(now>=end)at=-1;else next=Math.min(next,end);}
      }
      if(line.end!=null && now>=line.end)at=-1;
      else if(line.end!=null)next=Math.min(next,line.end);
      setIndex(at);
      if(!audio.paused && audio.playbackRate>0 && Number.isFinite(next))
        timer=setTimeout(update,Math.max(16,(next-now)*1000/audio.playbackRate));
    }
    const events=["playing","pause","seeked","seeking","ratechange","timeupdate"];
    events.forEach(e=>audio.addEventListener(e,update));
    document.addEventListener("visibilitychange",update);
    update();
    return ()=>{clearTimeout(timer);events.forEach(e=>audio.removeEventListener(e,update));document.removeEventListener("visibilitychange",update)};
  },[line,stream,offset,scale]);
  return line.words.map((word,i)=>JSX.jsx("span",{style:i===index?{textDecoration:"underline",textUnderlineOffset:"0.14em"}:undefined,children:word.text},i));
}
// A leading or closing note is not a boundary between two vocal sections.
export function lyricSections(lines,duration){
  const groups=[];
  let pending=null;
  for(const line of withMusicNotes(lines,duration)){
    if(line.note){pending=line;continue}
    if(!groups.length||pending){
      groups.push({key:String(line.time),note:pending,rows:[]});
      pending=null;
    }
    groups.at(-1).rows.push(line);
  }
  if(pending&&groups.length)groups.at(-1).tail=pending;
  return groups;
}

export function sectionMatches(groups,heard){
  const result={};
  for(const group of groups){
    if(group.rows.some(l=>l.words)||group.rows.length<2)continue;
    const base=Math.max(0,group.rows[0].time-15);
    const local=heard.filter(w=>w.time>=base&&w.time<=base+75)
      .map(w=>({...w,time:w.time-base}));
    if(local.length<3)continue;
    const match=vocalAnchor(group.rows.map(l=>({...l,time:l.time-base})),local);
    if(!match)continue;
    const shifts=Array.from(match.onsets,([time,t])=>t-time)
      .filter(v=>Number.isFinite(v)&&Math.abs(v)<=12).sort((a,b)=>a-b);
    const median=shifts[Math.floor(shifts.length/2)];
    const agree=shifts.filter(x=>Math.abs(x-median)<=0.55);
    if(agree.length>=2&&agree.length*2>shifts.length)
      result[group.key]=agree.reduce((a,b)=>a+b,0)/agree.length;
  }
  return result;
}

function moveLine(line,delta){
  const moved={...line,time:line.time+delta};
  if(line.end!=null)moved.end=line.end+delta;
  if(line.words)moved.words=line.words.map(w=>w.time==null?w:{
    ...w,time:w.time+delta,...(w.end==null?{}:{end:w.end+delta})
  });
  return moved;
}

export function sectionTimeline(groups,matches,heard,legacy,edits){
  const rows=[];
  for(let i=0;i<groups.length;i++){
    const {key,rows:lines,note,tail}=groups[i];
    const first=lines[0].time,last=lines.at(-1).time;
    const detected=matches[key];
    const auto=detected==null?legacy:Math.abs(detected-legacy)<0.12?legacy:detected;
    const manual=Number.isFinite(edits[key]);
    const desired=manual?edits[key]:auto;
    // Reserve the next entrance. A correction must never push the following verse.
    const next=groups[i+1];
    const ceiling=next?next.rows[0].time+(edits[next.key]??matches[next.key]??legacy)-last-0.1:Infinity;
    const floor=(rows.length?rows.at(-1).time+0.1:0)-first;
    const delta=Math.max(floor,Math.min(ceiling,desired));
    const shifted=lines.map(line=>moveLine(line,delta));
    const baseline=manual?lines.map(l=>moveLine(l,auto)):shifted;
    const matched=heard
      ?followVocals(baseline,heard,null).map(l=>manual?moveLine(l,delta-auto):l)
      :shifted;
    const meta={section:key,delta,manualSection:manual||(!Number.isFinite(detected)&&!!legacy)};
    if(note){
      const t=Math.max(rows.length?rows.at(-1).time+0.05:0,Math.min(note.time,matched[0].time-0.05));
      if(t<matched[0].time)rows.push({...note,...meta,time:t});
    }
    for(let j=0;j<matched.length;j++){
      const l=matched[j];
      const safe=l.time>=0&&l.time>(rows.at(-1)?.time??-1)&&l.time<Math.min(matched[j+1]?.time??Infinity,last+ceiling+0.05);
      rows.push({...(safe?l:shifted[j]),...meta});
    }
    if(tail)rows.push({...tail,...meta,time:Math.max(rows.at(-1).time+0.05,tail.time+delta)});
  }
  return rows;
}
// Recheck the clock against unambiguous phrases throughout a verse.
// Never stretch the text to the recording duration or across an instrumental gap.
export function followVocals(lines,heard,match){
  if(lines.length<3||heard.length<6)return alignWords(lines,heard,match);
  const scale=match?.scale??1,offset=match?.offset??0;
  const key=s=>normal(s).replaceAll("ё","е");
  const words=heard.filter(w=>Number.isFinite(w.time)&&key(w.text))
    .map(w=>({time:(w.time-offset)/scale,text:key(w.text)}));
  const index=new Map();
  function add(phrase,time){
    if(!index.has(phrase))index.set(phrase,[]);
    index.get(phrase).push(time);
  }
  for(let i=0;i+1<words.length;i++){
    const a=words[i],b=words[i+1],c=words[i+2];
    if(b.time<a.time)continue;
    const pair=a.text+" "+b.text;
    if(b.time-a.time<=2&&a.text!==b.text)add(pair,a.time);
    if(c&&c.time>=b.time&&c.time-a.time<=4)add(pair+" "+c.text,a.time);
  }
  const adjusted=lines.slice();
  let anchors=[];
  function apply(){
    // Require three independent, locally consistent onsets. Interpolate only
    // between confirmed points and leave unsupported ends on the original clock.
    const counts=new Map();
    for(const a of anchors)counts.set(a.start,(counts.get(a.start)||0)+1);
    const stable=anchors.filter((a,i)=>{
      if(counts.get(a.start)!==1)return false;
      let count=0;
      for(let j=Math.max(0,i-4);j<=Math.min(i+4,anchors.length-1);j++){
        if(i===j)continue;
        const b=anchors[j],dt=Math.abs(b.time-a.time);
        if(counts.get(b.start)!==1||dt<0.4||dt>32||Math.abs(a.delta-b.delta)>0.42+0.045*dt)continue;
        if((b.time-a.time)*(b.start-a.start)>0)count++;
      }
      return count>=2;
    });
    for(let k=1;k<stable.length;k++){
      const a=stable[k-1],b=stable[k],span=b.time-a.time;
      if(span<=0||span>32||b.start<=a.start||Math.abs(b.delta-a.delta)>0.42+0.045*span)continue;
      let left=a.delta,right=b.delta;
      if(Math.max(Math.abs(left),Math.abs(right))<0.15){
        // Use a common correction for small errors, never chase word jitter.
        const votes=stable.slice(Math.max(0,k-3),k+3)
          .filter(x=>Math.abs(x.time-(a.time+b.time)/2)<=20&&Math.abs(x.delta)<0.15)
          .map(x=>x.delta).sort((x,y)=>x-y);
        const mid=votes[Math.floor(votes.length/2)];
        if(votes.length<3||Math.abs(mid)<0.04||
           votes.filter(v=>Math.sign(v)===Math.sign(mid)&&Math.abs(v-mid)<=0.045).length<Math.max(3,Math.ceil(votes.length*0.8)))continue;
        left=right=mid;
      }
      for(let i=a.i;i<=b.i;i++){
        const l=lines[i],t=(l.time-a.time)/span;
        adjusted[i]=moveLine(l,left+(right-left)*t);
      }
    }
    anchors=[];
  }
  for(let i=0;i<lines.length;i++){
    const l=lines[i];
    if(!l.text||l.note||l.words){apply();continue}
    const head=l.text.trim().split(/\s+/,3).map(key);
    if(head.length<2||new Set(head).size<2)continue;
    const nearby=phrase=>(index.get(phrase)||[]).filter(t=>Math.abs(t-l.time)<=8);
    // Never resolve a repeated triple by shortening it. Each pair still
    // requires two independent nearby lines with consistent timing.
    let near=nearby(head.join(" "));
    if(!near.length&&head.length===3)near=nearby(head.slice(0,2).join(" "));
    if(near.length===1)anchors.push({i,time:l.time,start:near[0],delta:near[0]-l.time});
  }
  apply();
  for(let i=0;i<adjusted.length;i++){
    if(adjusted[i].time<0||(i&&adjusted[i].time<=adjusted[i-1].time))
      return alignWords(lines,heard,match);
  }
  return alignWords(adjusted,heard,match);
}

// Recover a timeline from recognized phrases, preserving the supplied spelling.
export function timePlainLyrics(text,heard){
  const key=t=>normal(t).replaceAll("ё","е");
  const rows=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if(rows.length<3||rows.length>600)return null;
  const words=heard.filter(w=>Number.isFinite(w.time)&&w.time>=0&&key(w.text));
  const keys=words.map(w=>key(w.text));
  const positions=new Map();
  for(let i=0;i<keys.length;i++){
    if(!positions.has(keys[i]))positions.set(keys[i],[]);
    positions.get(keys[i]).push(i);
  }
  const found=[];
  let cursor=0;
  for(const row of rows){
    const tokens=row.split(/\s+/).map(key).filter(Boolean);
    const n=Math.min(tokens.length,3);
    if(n<2||new Set(tokens.slice(0,n)).size<2)continue;
    const hit=positions.get(tokens[0])?.find(i=>i>=cursor&&
      i+ n<=keys.length&&words[i+n-1].time-words[i].time<=4&&
      tokens.slice(1,n).every((t,j)=>keys[i+j+1]===t));
    if(hit==null)continue;
    if(found.length&&words[hit].time<=found.at(-1).time)continue;
    cursor=hit+n;
    found.push({text:row,time:words[hit].time});
  }
  // Avoid inventing timestamps. Keep unmatched lines alongside the prior phrase.
  if(found.length<Math.max(3,rows.length*.75)||found[0].text!==rows[0]||
    found.at(-1).text!==rows.at(-1))return null;
  let j=0;
  const lines=[];
  for(const row of rows){
    if(found[j]?.text===row)lines.push({...found[j++]});
    else {
      if(lines.at(-1).text.includes("\n"))return null;
      lines.at(-1).text+="\n"+row;
    }
  }
  return lines;
}
