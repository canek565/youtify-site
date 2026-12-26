const assert = require('node:assert/strict');
const {clip, start, songCache} = require('../shared/linux200.json');
const choices = new Function(clip + '\nreturn musicClipChoices')();
const track = {title:'Night Ride', artist:'Example Band', durationMs:213000};
const row = {youtubeId:'abcdefghijk', title:'Night Ride', artist:'ExampleBandOfficialMusic',channelVerified:true,videoResult:true};
for (const suffix of [' | Official Music Video',' (Official Video)',' — Официальный клип']) {
  const originalTitle = 'Example Band - Night Ride' + suffix;
  assert.equal(choices(track,[{...row,originalTitle}]).length,1);
}
for (const originalTitle of ['Night Ride (кавер)','Night Ride fan-made video','New Song (Official Video)','Night Ride (Official Audio)']) {
  assert.equal(choices(track,[{...row,originalTitle}]).length,0);
}
async function timing(known) {
  const times=[];
  const mock={setTimeout(fn,t){times.push(t);queueMicrotask(fn)}};
  const env = new Function('window','fallback',`
    let alternateSearch,lookupTimer,fallbackTimer,backup;
    const youtube=new Promise(()=>{}),maySwitch=true,currentRequest=()=>true,track={};
    const officialSoundCloudRecording=x=>x,findOfficialSoundCloudAlternate=async()=>'other';
    ${start}
    return Promise.race(attempts).then(()=>backup);
  `);
  assert.equal(await env(mock,known),known||'other');
  assert.deepEqual(times,known?[160]:[50,350]);
}
(async()=>{
  await timing('known');await timing(null);
  let count=0, now=0;
  const query=new Function('api','performance','const pendingSongQueries=new Map();'+songCache+';return playbackSongs')({searchSongs:async key=>{count++;return key?[key]:[]}}, {now:()=>now});
  await Promise.all([query('example'),query('example')]);await query('example');assert.equal(count,1);
  now=16000;await query('example');assert.equal(count,2);
  await query('');await query('');assert.equal(count,4);
  console.log('clip matching, audio fallback and metadata cache OK');
})();
