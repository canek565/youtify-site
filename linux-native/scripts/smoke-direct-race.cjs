const assert = require("node:assert/strict");
const {raceDirectAudio} = require("../shared/audio-format.cjs");
const {setTimeout:wait} = require("node:timers/promises");
(async () => {
  const stop = new AbortController();
  const stale = [];
  const race = attempt => raceDirectAudio(attempt, stop.signal, url => stale.push(url), 10);
  let calls = 0;
  assert.equal(await race(async native => { calls++; return native && "primary"; }), "primary");
  assert.equal(calls, 1);
  assert.equal(await race(async native => {
    if (native) throw Error("rejected");
    return "retry";
  }), "retry");
  let loser;
  assert.equal(await race(async (native,signal) => {
    if (!native) return "backup";
    loser = signal;
    await wait(50);
    return "late";
  }), "backup");
  assert(loser.aborted);
  await wait(60);
  assert.deepEqual(stale, ["late"]);
  await assert.rejects(race(async () => null));
  const cancelled = race(async (_,signal) => {await wait(100,null,{signal});return "cancelled";});
  stop.abort();
  await assert.rejects(cancelled);
  console.log("Direct playback fallback, late response cleanup and cancellation passed");
})().catch(error => {console.error(error);process.exitCode=1;});
