"use strict";

const engine = require("./track-engine.cjs");

function codecPreference(mime, preferred) {
  if (mime.startsWith(preferred)) return 0;
  if (mime.startsWith("audio/mp4") || mime.startsWith("audio/webm")) return 1;
  return 2;
}

function selectAudioFormats(formats, preferred) {
  if (formats.length < 2) return formats;
  const pointer = engine?.prepare_audio_formats?.(formats.length);
  if (pointer) {
    const rows = new Float64Array(engine.memory.buffer, pointer, formats.length * 4);
    const urls = new Map();
    const mimes = new Map();
    const identity = (values, value) => {
      if (!values.has(value)) values.set(value, values.size);
      return values.get(value);
    };
    for (const [index, format] of formats.entries()) {
      const mime = format.mimeType.split(";")[0];
      const offset = index * 4;
      const preference = codecPreference(mime, preferred);
      rows[offset] = preference;
      rows[offset + 1] = preference === 2 ? 0 : Number(format.bitrate) || 0;
      rows[offset + 2] = identity(urls, format.url);
      rows[offset + 3] = identity(mimes, mime);
    }
    const count = engine.choose_audio_formats(formats.length);
    if (count === 2) return [formats[rows[0]], formats[rows[1]]];
    if (count === 1) return [formats[rows[0]]];
  }
  const ordered = [...formats].sort((a, b) => {
    const first = codecPreference(a.mimeType, preferred);
    const second = codecPreference(b.mimeType, preferred);
    return first - second || (first === 2 ? 0 : (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0));
  });
  const primary = ordered[0];
  const alternative = ordered.find(format => format.url !== primary.url &&
    format.mimeType.split(";")[0] !== primary.mimeType.split(";")[0]) ||
    ordered.find(format => format.url !== primary.url);
  return alternative ? [primary, alternative] : [primary];
}

const extractorHedgeDelay = engine?.playback_hedge_delay?.(1) ?? 95;

function waitForAudioBytes(stream, signal, timeout = engine.audio_probe_timeout()) {
  return new Promise((resolve,reject)=>{
    let timer,done=false;
    function finish(error){
      if(done)return;
      done=true;
      clearTimeout(timer);
      stream.off("readable",check);
      stream.off("end",closed);
      stream.off("close",closed);
      stream.off("error",finish);
      signal?.removeEventListener("abort",check);
      if(error){stream.destroy(); reject(error);}
      else resolve();
    }
    function probe(end,expired){
      switch(engine.probe_audio(!!signal?.aborted,stream.readableLength,end,expired)){
        case 1:return finish();
        case 2:return finish(signal.reason || new Error("Aborted"));
        case 3:return finish(new Error("Audio stream ended before sending data"));
        case 4:return finish(new Error("Audio stream sent no data"));
      }
    }
    function check(){probe(stream.destroyed||stream.readableEnded,false)}
    function closed(){probe(true,false)}
    timer=setTimeout(()=>probe(false,true),timeout);
    stream.on("readable",check);
    stream.once("end",closed);
    stream.once("close",closed);
    stream.once("error",finish);
    signal?.addEventListener("abort",check,{once:true});
    check();
  });
}

async function firstResponsiveFormat(formats, open, discard, signal, alternateDelay=engine.playback_hedge_delay(0)){
  signal?.throwIfAborted();
  if(!formats[0])throw new Error("No matching audio format");
  if(!formats[1])return open(formats[0],signal);
  return new Promise((resolve,reject)=>{
    let state=engine.format_start(true);
    const controllers=[],errors=[];
    const timer=setTimeout(()=>step(0,0),alternateDelay);
    function stop(){
      clearTimeout(timer);
      signal?.removeEventListener("abort",abort);
    }
    function abort(){step(0,3)}
    function step(lane,event,value){
      const result=engine.format_event(state,lane,event);
      state=result&255;
      if(event===2)errors[lane]=value;
      switch(result>>>8){
        case 1:clearTimeout(timer); start(1); break;
        case 2:stop(); controllers[1-lane]?.abort(); resolve(value); break;
        case 3:discard(value); break;
        case 4:stop(); reject(new AggregateError(errors,"No responsive audio format")); break;
        case 5:stop(); controllers.forEach(c=>c.abort()); reject(signal.reason); break;
      }
    }
    async function start(lane){
      const c=controllers[lane]=new AbortController();
      let url;
      try{url=await open(formats[lane],signal ? AbortSignal.any([signal,c.signal]) : c.signal);}
      catch(error){step(lane,2,error);return;}
      step(lane,1,url);
    }
    signal?.addEventListener("abort",abort,{once:true});
    start(0);
  });
}

module.exports = { selectAudioFormats, firstResponsiveFormat, extractorHedgeDelay, waitForAudioBytes };


// Both paths must validate the recording and receive audio before winning.
module.exports.raceDirectAudio = async function (attempt, signal, discard, delay = engine.startup_budget(0)) {
  signal.throwIfAborted();
  const controls = [new AbortController(), new AbortController()];
  let timer, release, state = 0;
  const step = (index, event) => {
    const next = engine.direct_transition(state, index, signal.aborted ? 3 : event);
    const changed = next !== state;
    state = next;
    return changed;
  };
  const gate = new Promise(resolve => {
    release = resolve;
    timer = setTimeout(resolve, delay);
  });
  signal.addEventListener("abort", release, {once:true});
  try {
    return await Promise.any(controls.map(async (control, index) => {
      const active = AbortSignal.any([signal, control.signal]);
      if (index) await gate;
      if (!step(index, 0)) throw Error("Already playing");
      active.throwIfAborted();
      try {
        const url = await attempt(index === 0, active);
        if (!url) throw Error("Missing audio");
        if (active.aborted || !step(index, 1)) {
          discard(url);
          throw Error("Obsolete audio");
        }
        return url;
      } finally {
        step(index, 2);
        if (!index) release();
      }
    }));
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", release);
    controls.forEach((control,i) => { if (i !== engine.direct_winner(state)) control.abort(); });
  }
};
