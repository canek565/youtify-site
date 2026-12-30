"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const code = fs.readFileSync(process.argv[2], "utf8");
const start = code.indexOf("function SoundCloudPlayer(");
const end = code.indexOf("\nfunction ", start + 1);
assert.ok(start >= 0 && end > start);

function widget() {
  let now = 0, poll, receive, reloads = 0, fallback = 0;
  const recording = "https://soundcloud.com/artist/track";
  const origin = "https://w.soundcloud.com";
  const calls = [];
  const positions = [];
  const frame = { contentWindow: {}, get src() { return recording; }, set src(_) { reloads++; } };
  const state = { soundCloudRecording: recording, current: { id: "track" }, playing: true, volume: 1, progress: 0,
    setDuration() {}, setPlaying(value) { this.playing = value; }, loadRecommendations() {}, showToast() {},
    async play(track, source, inQueue, excluded, progress, skipWidget) {
      assert.equal(track.id, "track");
      assert.equal(source, "youtube");
      assert.equal(skipWidget, true);
      fallback++;
      return false;
    }
  };
  const useStore = select => select(state);
  useStore.getState = () => state;
  useStore.setState = () => {};
  const refs = [{ current: frame }, {}];
  const wasm=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(require("path").join(require("path").dirname(process.argv[2]),"track-selection.wasm"))),{catalog:{same_recording:()=>0}}).exports; const sandbox = {playbackEngine:()=>wasm,
    useStore, performance: { now: () => now }, URLSearchParams,
    reactExports: { useRef: () => refs.shift(), useLayoutEffect: fn => fn(), useEffect: () => {} },
    jsxRuntimeExports: { jsx: (_type, attributes) => attributes },
    sendSoundCloudCommand: (name, value) => calls.push([name, value]),
    SOUNDCLOUD_WIDGET_ORIGIN: origin, playsSinceMix: 0, tr: text => text,
    rememberPlayedTrack: () => {}, api: { discordActivity: () => {} },
    window: { addEventListener: (_event, listener) => { receive = listener; },
      setInterval: listener => { poll = listener; }, removeEventListener() {}, clearInterval() {} }
  };
  vm.runInNewContext(code.slice(code.indexOf("let startupWatch;"),code.indexOf("function watchStartup(")) + code.slice(code.indexOf("function outputVolume("),code.indexOf("function LouderSetting(")) + code.slice(start, end) + "\nSoundCloudPlayer", sandbox)({
    onProgress: position => positions.push(position), onFinish() {}
  });
  return { calls, state, positions, get reloads() { return reloads; }, get fallback() { return fallback; },
    time(value) { now = value; poll(); },
    message(method, value, messageOrigin = origin) { receive({ source: frame.contentWindow, origin: messageOrigin, data: method==="getPosition"?{method,value}:JSON.stringify({method,value}) }); }
  };
}
const retry = widget();
retry.message("ready", null, "https://example.test");
assert.equal(retry.calls.length, 0);
retry.message("ready");
retry.message("pause");
assert.equal(retry.state.playing, true);
retry.time(1100);
assert.equal(retry.calls.filter(([name]) => name === "play").length, 2);
retry.message("play");
retry.message("playProgress", { currentPosition: 0 });
retry.time(4500);
assert.equal(retry.reloads, 1);
retry.message("ready");
retry.message("playProgress", { currentPosition: 250 });
retry.time(12000);
assert.deepEqual(retry.positions, [0.25]);
assert.equal(retry.fallback, 0);

const failed = widget();
failed.time(4500);
failed.time(11000);
failed.time(18000);
assert.equal(failed.reloads, 1);
assert.equal(failed.fallback, 1);

const paused = widget();
paused.state.playing = false;
paused.message("ready");
paused.time(18000);
assert.equal(paused.reloads, 0);
assert.equal(paused.calls.some(([name]) => name === "play"), false);
console.log("SoundCloud startup retries, stalled widget replacement, playback detection and pause verified.");

const noProgress=widget();
noProgress.message("ready");
noProgress.time(350);
assert.ok(noProgress.calls.some(([name])=>name==="getPosition"));
noProgress.message("getPosition",150);
noProgress.message("getPosition",150);
assert.deepEqual(noProgress.positions,[]);
noProgress.message("getPosition",460);
noProgress.time(5200);
assert.deepEqual(noProgress.positions,[0.46]);
assert.equal(noProgress.reloads,0);
const preview=widget();
preview.message("ready");
preview.message("getCurrentSound",{policy:"SNIP"});
assert.equal(preview.fallback,1);
const buffering=widget();
buffering.message("ready");
buffering.message("play");
buffering.time(1100);
assert.equal(buffering.calls.filter(([name])=>name==="play").length,1);
buffering.time(2200);
assert.equal(buffering.calls.filter(([name])=>name==="play").length,2);
