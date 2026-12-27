"use strict";
const fs=require("fs"),parts=require("./linux200.json");
module.exports=function apply(bundle,html,css){
 let s=fs.readFileSync(bundle,"utf8").replaceAll("\r\n","\n");
 function edit(a,b){if(!s.includes(a))throw Error("Missing Linux UI anchor: "+a);s=s.replace(a,()=>b)}
 edit("api.searchArtists(q2)","sharedCatalog(\"searchArtists\",q2)");
 edit("api.searchYoutube(q2)","sharedCatalog(\"searchYoutube\",q2)");
 edit("api.searchDeezer(q2)","sharedCatalog(\"searchDeezer\",q2)");
 edit("    const q2 = (query ?? get().query).trim();","    const q2 = (query ?? get().query).trim();\n    if(isIntroClip(q2)){\n      set({submittedQuery:q2,sourceMode:\"all\",results:[],soundCloudResults:[],spotifyResults:[],artistResults:[],artists:[],searchLibraryMatches:[],loadingMore:false,spotifyNextOffset:null,errors:{},loading:{spotify:false,youtube:false,deezer:false,soundcloud:false}});\n      return;\n    }");
 edit("if (!showAlbums || !submitted) return;","if (!showAlbums || !submitted || isIntroClip(submitted)) return;");
 edit("  if (!query.trim() && results.length === 0 && spotifyResults.length === 0) {","  if(isIntroClip(submitted)&&query.trim())return jsxRuntimeExports.jsxs(\"button\",{\n    className:\"track-row\",type:\"button\",onClick:()=>openMusicClip(introClip),children:[\n      jsxRuntimeExports.jsx(Youtube,{size:18}),\n      jsxRuntimeExports.jsx(\"img\",{width:56,height:42,alt:\"\",src:\"https://i.ytimg.com/vi/L4FHnzid-VM/hqdefault.jpg\"}),\n      jsxRuntimeExports.jsx(\"strong\",{children:introClip.title}),\n      jsxRuntimeExports.jsx(\"span\",{children:introClip.artist})]});\n  if (!query.trim() && results.length === 0 && spotifyResults.length === 0) {");
 edit("function videoUrl(track)",parts.clip+"function videoUrl(track)");
 edit("void openExternal(videoUrl(track));","openMusicClip(track,!isCurrent);");
 edit("void window.api.openExternal(videoUrl(current))","openMusicClip(current)");
 edit("function Library({ onOpenTrackArtist })",parts.library+"function Library({ onOpenTrackArtist })");
 edit('className: "library", children: [','className: "library", children: [jsxRuntimeExports.jsx(OfflineLibrary,{}),');
 edit("  volume: loadVolume(),",parts.volume);
 edit("function SettingsModal()",parts.louder+"function SettingsModal()");
 edit('checked: draft.allowLiveVersions','checked: draft.allowLiveVersions');
 const pos=s.lastIndexOf('jsxRuntimeExports.jsxs("label"',s.indexOf('checked: draft.allowLiveVersions'));
 if(pos<0)throw Error("settings");
 s=s.slice(0,pos)+"jsxRuntimeExports.jsx(LouderSetting,{language}),\n"+s.slice(pos);
 edit('const volume = useStore(state => state.volume);','const volume = useStore(outputVolume);');
 edit('Math.round(state.volume * 100)','widgetVolume(outputVolume(state))');
 edit('Math.round(volume * 100), frameRef.current','widgetVolume(volume), frameRef.current');
 const main=s.lastIndexOf("const volume = useStore((state) => state.volume);");
 if(main<0)throw Error("volume");
 s=s.slice(0,main)+s.slice(main).replace("const volume = useStore((state) => state.volume);","const volume = useStore(outputVolume);");
 const start=s.indexOf("    const lookupBackup=()=>alternateSearch"),stop=s.indexOf("    const full=await Promise.race(attempts)",start);
 if(start<0||stop<start)throw Error("timing");
 s=s.slice(0,start)+parts.start+s.slice(stop);
 s=s.replace(/function playbackSongs\(phrase\)[\s\S]*?(?=function songSource)/,()=>parts.songCache);
 // WebKitGTK does not send an HTTP referrer from the custom Tauri scheme.
 edit('const origin="https://www.youtube-nocookie.com";','const origin="https://youtify-site.vercel.app";');
 edit('frame.src=origin+"/embed/"+select.value+"?autoplay=1&controls=0&disablekb=1&cc_load_policy=0&iv_load_policy=3&playsinline=1&rel=0&enablejsapi=1&start="','frame.src=origin+"/linux-video#id="+select.value+"&start="');

 edit('playbackHedgeDelay(4));','Math.min(120,playbackHedgeDelay(4)));');
 edit('after(160).then(()=>search(()=>playbackSongs(queries.full)', 'after(70).then(()=>search(()=>playbackSongs(queries.full)');
 edit('lookup[stage](delay)', 'lookup[stage](stage<2?Math.min(delay,65):delay)');
 edit('    const available = (await lookup(query)).filter(candidate =>','    const rows=await lookup(query);\n    if(inactive())throw new Error("Selection completed");\n    const available = rows.filter(candidate =>');


 edit("const url = new URL(track.soundCloudUrl || track.externalUrl);\n      if (url.origin === \"https://soundcloud.com\" && !url.username && !url.password &&\n          /^\\/[\\w-]+\\/[\\w-]+$/.test(url.pathname)) return url.origin + url.pathname;","for (const raw of [track.soundCloudUrl,track.externalUrl]) {\n        if(!raw)continue;\n        let url;\n        try {url=new URL(raw)}catch{continue}\n        if(![\"https://soundcloud.com\",\"https://www.soundcloud.com\",\"https://m.soundcloud.com\"].includes(url.origin)||url.username||url.password)continue;\n        const path=url.pathname.replace(/\\/$/,\"\");\n        if(/^\\/[\\w-]+\\/[\\w-]+$/.test(path)&&!/^\\/(?:search|discover|you|stream|charts|station)\\//i.test(path))return \"https://soundcloud.com\"+path;\n      }");
 edit("try { data = JSON.parse(event.data); } catch { return; }\n      const { method, value } = data || {};\n      if (method === \"ready\") {initialize();send(\"getCurrentSound\");}","try { data = typeof event.data===\"string\"?JSON.parse(event.data):event.data; } catch { return; }\n      let { method, value } = data || {};\n      if (method === \"ready\") { initialize();send(\"getCurrentSound\"); }\n      if(method===\"getPosition\" && !started && ready && Number.isFinite(value) && value>0 && useStore.getState().playing){\n        if(value>lastPosition && lastPosition>0){ method=\"playProgress\";value={currentPosition:value}; }\n        else lastPosition=value;\n      }");
 edit("let lastPlay = -Infinity;","let lastPlay = -Infinity, lastPosition = 0;");
 edit("frame.src = frame.src;","lastPosition=0;\n        frame.src = frame.src;");
 edit("if(action===1) send(\"getDuration\");\n      if(action===2) requestPlay();","if(action===5)waitingSince=now;\n      if(abandoned || started || !state.playing || state.soundCloudRecording!==recording)return;\n      if(action===1 || (action==null && !ready)) { send(\"addEventListener\",\"ready\");send(\"getDuration\"); }\n      if(ready)send(\"getPosition\");\n      if(action===2 || (action==null && ready && now-lastPlay>=950)) requestPlay();\n      if(action==null && now-waitingSince>6500)retry();");
 edit("if(action===5) waitingSince=now;","");
 edit("send(\"pause\");\n      state.setPlaying(false);","send(\"pause\");\n      state.setPlaying(false);\n      useStore.setState({soundCloudRecording:null});");
 edit("key: recording, ref: frameRef, className: \"soundcloud-recording\",","key: recording, ref: frameRef, referrerPolicy:\"origin\", className: \"soundcloud-recording\",");
 edit("function shuffleCollection(tracks) {\n  const order = shuffleTracks(tracks);","function shuffleCollection(tracks,currentId) {\n  // The visible list and the playback cursor must start at the same slot.\n  const at=currentId==null?-1:tracks.findIndex(t=>t.id===currentId);\n  const pool=at<0?tracks:tracks.slice(0,at).concat(tracks.slice(at+1));\n  const order=shuffleTracks(pool);\n  if(at>=0)return [tracks[at],...order];");
 edit("playlistId: playlist.id, playlistTracks: shuffleCollection(playlist.tracks),","playlistId: playlist.id, playlistTracks: shuffleCollection(playlist.tracks,state.current.id),");
 edit("playlistTracks: shuffle ? shuffleCollection(tracks) : tracks,","playlistTracks: shuffle ? shuffleCollection(tracks,state.current?.id) : tracks,");
 edit("const queue = shuffle ? shuffleCollection(playlist.tracks) : keepShuffle ? collectionOrder(playlist.tracks, state.playlistTracks) : playlist.tracks;","const queue = shuffle || (keepShuffle && !trackId) ? shuffleCollection(playlist.tracks) : keepShuffle ? collectionOrder(playlist.tracks, state.playlistTracks) : playlist.tracks;");
 edit("} else if (playlist.tracks.some(track => track.id === state.current?.id)) {","} else if (state.playing && playlist.tracks.some(track => track.id === state.current?.id)) {");
 edit("function Player({ audioRef, onTogglePlay, onArtistClick })","async function showNativeQueue(){\n const state=useStore.getState();\n const rows=filterLive(playbackQueue(state),state.config.allowLiveVersions);\n const current=rows.findIndex(t=>t.id===state.current?.id);\n try{\n  const index=await window.__TAURI__.core.invoke(\"show_queue\",{\n    details:rows.map(t=>[String(t.album||\"\"),Number.isSafeInteger(t.durationMs)&&t.durationMs>0?t.durationMs:0]),tracks:rows.map(t=>[String(t.title||\"\"),String(t.artist||\"\")]),current:current<0?null:current,\n    labels:[tr(\"Очередь\"),tr(\"Поиск\"),tr(\"Сейчас играет\"),tr(\"Ничего не найдено\")]\n  });\n  const latest=useStore.getState();\n  if(Number.isInteger(index)&&rows[index]&&latest.playlistId===state.playlistId&&latest.activeProfileId===state.activeProfileId){\n    void latest.play(rows[index],undefined,true);\n  }\n }catch{useStore.getState().showToast(tr(\"Не удалось открыть очередь\"))}\n}\nfunction Player({ audioRef, onTogglePlay, onArtistClick })");
 edit("className: \"icon-button\", title: tr(\"Очередь\")","className: \"icon-button\", onClick: showNativeQueue, title: tr(\"Очередь\")");
 edit("function useRowSources(track,active){","const sessionYoutubeSources=new Set();\nfunction useYoutubeAvailability(track,active){\n const key=sourceKeyForRow(track);\n reactExports.useLayoutEffect(()=>{\n   if(!active)return;\n   sessionYoutubeSources.delete(key);\n   sessionYoutubeSources.add(key);\n   if(sessionYoutubeSources.size>512)sessionYoutubeSources.delete(sessionYoutubeSources.values().next().value);\n },[key,active]);\n return active||sessionYoutubeSources.has(key)||!!track.youtubeId||!!checkedYouTube(track);\n}\nfunction useRowSources(track,active){\n const confirmed=useYoutubeAvailability(track,active);");
 edit("return [ref,eligible && (active || track.youtubeId || checkedYouTube(track))?[...list,\"youtube\"]:list];","return [ref,!list.includes(\"youtube\") && confirmed?[...list,\"youtube\"]:list];");
 edit("const availableOn = track.availableOn ?? [track.platform];\n  const isCurrent = Boolean(current && sameLibraryRecording(current, track));","const listed = track.availableOn ?? [track.platform];\n  const isCurrent = Boolean(current && sameLibraryRecording(current, track));\n  const confirmed=useYoutubeAvailability(track,isCurrent && playingSource===\"youtube\");\n  const availableOn=confirmed&&!listed.includes(\"youtube\")?[...listed,\"youtube\"]:listed;");
 fs.writeFileSync(bundle,s);
 fs.writeFileSync(html,fs.readFileSync(html,"utf8").replace("frame-src https://w.soundcloud.com;","frame-src https://w.soundcloud.com https://www.youtube-nocookie.com https://youtify-site.vercel.app/linux-video;"));
 fs.appendFileSync(css,"\n#music-clip{"+parts.css);
};
