const fs=require("node:fs");
function profileInput(engine,fields){
  const bytes=new TextEncoder().encode(fields.join("\0"));
  const ptr=engine.profile_query_buffer(bytes.length);
  if(!ptr)return false;
  new Uint8Array(engine.memory.buffer,ptr,bytes.length).set(bytes);
  return true;
}
function profileScores(rows,query,mode){
  if(!rows.length)return [];
  const engine=playbackEngine();
  if(!engine?.query_profiles)return null;
  const fields=[mode===3?"":artistProfileKey(query)];
  for(const row of rows){
    const value=mode===1?row.artist:mode===3?row:row.name;
    fields.push(artistProfileKey(value),mode===1?artistProfileKey(canonicalTitle(row.title)):mode===0?"":artistProfileName(value).replaceAll("\0",""));
  }
  if(!profileInput(engine,fields))return null;
  const ptr=engine.query_profiles(mode,rows.length);
  return ptr?new Uint32Array(engine.memory.buffer,ptr,rows.length).slice():null;
}
function rustSubscription(first,second){
  const engine=playbackEngine();
  if(!engine?.subscription_matches)return null;
  const a=String(first.id),b=String(second.id);
  if(a.includes("\0")||b.includes("\0"))return null;
  if(!profileInput(engine,[a,b,artistProfileKey(first.name),artistProfileKey(second.name)]))return null;
  const result=engine.subscription_matches();
  return result<0?null:!!result;
}
const file=process.argv[2];
let s=fs.readFileSync(file,"utf8").replaceAll("\r\n","\n");
function edit(a,b){
  if(s.split(a).length!==2)throw Error(a);
  s=s.replace(a,()=>b);
}
const entry="function sameSubscription(first, second) {";
edit(entry,[profileInput,profileScores,rustSubscription].join("\n")+"\n"+entry+`
  const native=rustSubscription(first,second);
  if(native!==null)return native;`);
edit("function meaningfulArtist(value) {",`function meaningfulArtist(value) {
  const valid=profileScores([value],"",3);
  if(valid)return !!valid[0];`);
edit(`function deriveArtists(tracks) {
  const candidates = [];
  for (const track of tracks) {
    const name = trackArtistProfileName(track);
    if (!meaningfulArtist(name) || isRemixOrCover(track)) continue;`,`function deriveArtists(tracks) {
  const candidates = [];
  const names=tracks.map(trackArtistProfileName);
  const valid=profileScores(names,"",3);
  for (const [i,track] of tracks.entries()) {
    const name = names[i];
    if (!(valid?valid[i]:meaningfulArtist(name)) || isRemixOrCover(track)) continue;`);
edit("  const matchingTracks = tracks.filter(track => artistSearchScore",`  const matches=profileScores(tracks,query,1);
  const remote=profileScores(catalog,query,2);
  const matchingTracks = matches?tracks.filter((_,i)=>matches[i]):tracks.filter(track => artistSearchScore`);
edit(`  const candidates = [...catalog.filter(item => artistSearchScore(item.name, query)), ...inferred]
    .filter(artist => meaningfulArtist(artist.name))`,`  const accepted=catalog.filter((item,i)=>remote?remote[i]:artistSearchScore(item.name,query)&&meaningfulArtist(item.name));
  const candidates = [...accepted, ...inferred]`);
edit(`  return sortByNumericRank(mergeArtistProfiles(candidates, artistProfileKey, false),
    artist => artistSearchScore(artist.name, query), artist => Number(artist.popularity));`,`  const merged=mergeArtistProfiles(candidates, artistProfileKey, false);
  const scores=profileScores(merged,query,0);
  const rank=scores && new Map(merged.map((item,i)=>[item,scores[i]]));
  return sortByNumericRank(merged, artist=>rank?.get(artist)??artistSearchScore(artist.name,query),
    artist=>Number(artist.popularity));`);
fs.writeFileSync(file,s);
