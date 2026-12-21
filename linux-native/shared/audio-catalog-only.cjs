(function patch(){
const fs=require('fs'),file=process.argv[2];let s=fs.readFileSync(file,'utf8')
function catalogAudio(t){
  if(t.platform!=="youtube" && !String(t.id||"").startsWith("yt:"))return true;
  if(Array.isArray(t.availableOn)&&t.availableOn.some(p=>p!=="youtube"))return true;
  const kind=t.musicVideoType||t.youtubeRecording?.musicVideoType;
  if(kind==="MUSIC_VIDEO_TYPE_ATV")return true;
  if(kind==="MUSIC_VIDEO_TYPE_OMV"||kind==="MUSIC_VIDEO_TYPE_SHORTS")return false;
  const raw=String(t.originalTitle||t.title||"");
  if(/\b(?:official\s+(?:music\s+)?video|music video|video clip|official visualizer|official mv|lyric video|video oficial|clip officiel|visualiser|teaser|trailer)\b|официальный клип|відеокліп|#shorts\b/i.test(raw))return false;
  if(/\b(?:official audio|audio only|album audio)\b|[-–]\s*Topic$/i.test(raw+" "+(t.artist||"")))return true;
  if(kind==="MUSIC_VIDEO_TYPE_UGC"||kind==="MUSIC_VIDEO_TYPE_OFFICIAL_SOURCE_MUSIC")return false;
  if(/(?:^|\/)(?:[\w-]+\.)?ytimg\.com\/vi(?:_webp)?\//i.test(t.artwork||""))return false;
  if(!t.artwork)return false;
  if(trackAlbumName(t))return true;
  const parts=raw.split(/\s+[-–—]\s+/);
  const lead=scNorm(String(t.artist||"").split(/,| & | feat\.? /i)[0]);
  return !lead||parts.length===1||!scNorm(parts[0]).startsWith(lead);
}
function songSource(t){
 if(!t)return false;
 const type=t.musicVideoType;
 if(type==="MUSIC_VIDEO_TYPE_ATV")return true;
 if(type && type!=="MUSIC_VIDEO_TYPE_UGC")return false;
 return /\b(?:official audio|audio only|album audio)\b|[-–]\s*Topic$/i.test((t.originalTitle||t.title||"")+" "+(t.artist||"")) &&
 !/\b(?:video|mv|teaser|trailer)\b|клип/i.test(t.originalTitle||t.title||"");
}
function change(from,to){if(!s.includes(from))throw Error(from);s=s.replace(from,()=>to)}
change('function mergeTracks(spotify,',catalogAudio.toString()+'\nfunction mergeTracks(spotify,');
change('const tracks = [...spotify, ...youtube, ...deezer].map(localizeTrack)',`const sourceRows = [...spotify, ...youtube, ...deezer];
  const tracks = (keepLibraryOrder && !matchCatalogRow ? sourceRows : sourceRows.filter(catalogAudio)).map(localizeTrack)`);
change('const releaseTracks = filterLive([...songs, ...deezer],','const releaseTracks = filterLive([...songs, ...deezer].filter(catalogAudio),');
change('function titleResults(query,rows){','function titleResults(query,rows){\n  rows=rows.filter(catalogAudio);');
const stream='function requestPlaybackStream(selection, id, options) {';
change(stream,songSource.toString()+'\n'+stream+'\n  if(!songSource(options?.catalog))return Promise.resolve(null);');
change('function linkedYoutubeCandidate(track) {','function linkedYoutubeCandidate(track) { const row=rawLinkedYoutube(track);return songSource(row)?row:null; }\nfunction rawLinkedYoutube(track) {');
if(s.includes('youtify-stream-cache-v7')){
 change('youtify-stream-cache-v7','youtify-stream-cache-v8');
 change('{ selectedEdit: true, expected: track }','{ selectedEdit: true, catalog: linked, expected: track }');
 change('if(!allowsEdition(track,candidate) ||','if(!songSource(candidate)||!allowsEdition(track,candidate) ||');
}
const trackAlbumName=t=>t.album,scNorm=s=>s.toLowerCase().replace(/[^a-z]/g,""),assert=require('assert').strict;
for(const title of ['Oliver Tree - Hurt','Oliver Tree - Life Goes On','Oliver Tree & Robin Schulz - Miss You (Sped Up)','Oliver Tree & David Guetta - Here We Go Again']){
 const video={title,platform:'youtube',artist:'Oliver Tree',artwork:'thumbnail'};
 assert(!catalogAudio(video));
 assert(!songSource(video));
 assert(!songSource({...video,musicVideoType:"MUSIC_VIDEO_TYPE_OMV"}));
 assert(songSource({...video,musicVideoType:"MUSIC_VIDEO_TYPE_ATV"}));
 assert(!catalogAudio({...video,musicVideoType:'MUSIC_VIDEO_TYPE_OMV',album:'Album'}));
 assert(catalogAudio({...video,musicVideoType:'MUSIC_VIDEO_TYPE_ATV'}));
 assert(catalogAudio({...video,platform:'soundcloud'}));
}
assert(!catalogAudio({platform:'youtube',title:'Song',originalTitle:'Song (Official Music Video)',artwork:'thumb'}));
assert(catalogAudio({platform:'youtube',title:'Miss You (Sped Up)',artwork:'album',album:'Miss You'}));
assert(catalogAudio({platform:'deezer',title:'Hurt',musicVideoType:'MUSIC_VIDEO_TYPE_OMV'}));
change('mergeTracks([], [...songs, ...youtube], deezer)','mergeTracks([], [...songs, ...youtube.filter(t=>t.musicVideoType==="MUSIC_VIDEO_TYPE_ATV" && trackAlbumName(t))], deezer)');
fs.writeFileSync(file,s)
})()
