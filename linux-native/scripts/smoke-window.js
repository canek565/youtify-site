if(window.__youtifyTestAudio==="covers"){
(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const wait=async fn=>{for(let i=0;i<180;i++){const v=fn();if(v)return v;await sleep(75);}throw Error("timeout");};
  try{
    if(!sessionStorage.coverTest){
      const picture=color=>{
        const c=document.createElement("canvas"); c.width=c.height=90;
        const ctx=c.getContext("2d");ctx.fillStyle=color;ctx.fillRect(0,0,90,90);
        return c.toDataURL();
      };
      const tracks=Array.from({length:80},(_,i)=>({
        id:"audit:"+i,title:"Sample "+i,artist:"Fixture",platform:"deezer",durationMs:180000,
        artwork:i===17?"http://127.0.0.1:8766/retry":picture(i>=77?"#fd05eb":"#036bd3")
      }));
      localStorage.setItem("youtify-onboarding-v1","1");
      localStorage.setItem("youtify-active-profile","audit");
      localStorage.setItem("youtify-profiles",JSON.stringify([{id:"audit",name:"Audit",likedTracks:[],recentTracks:[]}]));
      localStorage.setItem("youtify-playlists:audit",JSON.stringify([{id:"audit",name:"Cover fixture",cover:picture("#ffaa00"),tracks}]));
      sessionStorage.coverTest="1";location.reload();return;
    }
    const input=await wait(()=>document.querySelector(".search-bar input"));
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"the right person in the right place");
    input.dispatchEvent(new Event("input",{bubbles:true}));
    await sleep(120);
    input.form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));
    await wait(()=>document.querySelector(".track-card-art .linux-card-image img")?.naturalWidth);
    await sleep(6000);
    const visible=[...document.querySelectorAll(".track-card-art")].filter(el=>el.getBoundingClientRect().top<innerHeight-100);
    const ready=visible.filter(el=>el.querySelector("img")?.naturalWidth);
    console.log("Visible search artwork",ready.length,visible.length);
    await window.api.audioTiming("unavailable",700000+visible.length*100+ready.length);
    if(!ready.length) throw Error("empty search covers");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"ozzy osborne");
    input.dispatchEvent(new Event("input",{bubbles:true}));
    await sleep(120);
    input.form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));
    const ozzy=await wait(()=>[...document.querySelectorAll(".search-artists button")].find(b=>b.textContent.includes("Ozzy Osbourne")));
    ozzy.click();
    await wait(()=>document.querySelector(".artist-hero h1")?.textContent.includes("Ozzy Osbourne"));
        (await wait(()=>[...document.querySelectorAll("button")].find(b=>b.textContent.includes("Cover fixture")))).click();
    const rows=await wait(()=>{const a=document.querySelectorAll(".track-row .track-artwork");return a.length===80 && a;});
    await wait(()=>document.querySelector("img.playlist-cover.large")?.naturalWidth);
    for(const n of [16,17,20,79]){
      rows[n].scrollIntoView({block:"center"});
      await wait(()=>rows[n].querySelector("img")?.naturalWidth);
    }
    await sleep(650);
    await window.api.audioTiming("unavailable",888888);
  }catch(e){await window.api.audioTiming("unavailable",888887);}
})();
} else if (['audit','pulse'].includes(window.__youtifyTestAudio)) {
(async () => {
  const cases=window.__youtifyTestAudio==="pulse"?Array.from({length:5},(_,i)=>["Fixture","Pulse "+i,4]):[["The Prodigy","Invaders Must Die",296],["twenty one pilots","Shy Away",175],["The Weeknd","Blinding Lights",200],["Oliver Tree","Superhero",198]];
  const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
  const report = ms => window.api.audioTiming("unavailable",ms);
  const wait = async fn => {
    for(let i=0;i<100;i++){ const value=fn(); if(value)return value; await sleep(60); }
    throw Error("missing control");
  };
  try {
    const i=Number(sessionStorage.getItem("auditIndex")||0);
    if (i===cases.length) return report(999999);
    if (sessionStorage.getItem("auditReady")!==String(i)){
      const [artist,title,seconds]=cases[i];
      const track={id:"audit:"+i,title,artist,platform:"deezer",durationMs:seconds*1000};
      const canvas=document.createElement("canvas");canvas.width=canvas.height=600;
      const c=canvas.getContext("2d");c.fillStyle="#ffaa00";c.fillRect(0,0,600,600);
      localStorage.setItem("youtify-onboarding-v1","1");
      localStorage.setItem("youtify-volume","0");
      localStorage.setItem("youtify-active-profile","audio-audit");
      localStorage.setItem("youtify-profiles",JSON.stringify([{id:"audio-audit",name:"Audit",likedTracks:[],recentTracks:[]}]));
      localStorage.setItem("youtify-playlists:audio-audit",JSON.stringify([{id:"audit",name:"Playback audit fixture",cover:canvas.toDataURL(),tracks:[track]}]));
      sessionStorage.setItem("auditReady",String(i));
      location.reload(); return;
    }
    const find = fn => [...document.querySelectorAll("button")].find(b=>fn(b.textContent.trim()));
    (await wait(()=>find(t=>t.includes("Playback audit fixture")))).click();
    const button=await wait(()=>find(t=>/^(Play|Слушать)$/.test(t)));
    if(window.__youtifyTestAudio==="audit"){
      const img=await wait(()=>document.querySelector("img.playlist-cover.large"));
      await img.decode();
      const rect=img.getBoundingClientRect();
      const ctx=document.createElement("canvas").getContext("2d");
      ctx.drawImage(img,0,0);
      if(rect.width<150||rect.height<150||ctx.getImageData(0,0,1,1).data[0]!==255||getComputedStyle(img).opacity==="0") throw Error("cover");
      await report(800000+i);
    }
    await sleep(300);
    const audio=document.querySelector("audio");
    let elapsed=0;
    audio.addEventListener("playing",()=>{elapsed=Math.round(performance.now()-start);},{once:true});
    const start=performance.now();
    button.click();
    while(performance.now()-start<15000 && !(elapsed && !audio.paused && audio.currentTime>0.2)) await sleep(40);
    await report((i+1)*100000+(elapsed && audio.currentTime>0.2 ? elapsed:99999));
    audio.pause();
    sessionStorage.setItem("auditIndex",String(i+1));
    location.reload();
  } catch(e){console.error(e);await report(999998);}
})();
} else {
(async () => {
  if (window.__youtifySmokeStarted) return;
  window.__youtifySmokeStarted = true;
  try {
    const version = await window.api.appVersion();
    if (version !== window.__youtifyTestVersion) throw new Error("Wrong version: " + version);
    const { loadTrackRanker, sortTracksByPopularity, restoreCollectionOrder, collectionDuration, buildPlaybackQueue,
      sortByNumericRank, pickShuffledQueueTrack, queueRemovalCursor, previousTrackIndex,
      removeLibraryTrack, updatePlayHistory, toggleLibraryFavorite, appendLibraryPage,
      selectDistinctLibraryItems, matchesLibraryPhrase } =
      await import("./assets/track-ranker.js");
    await loadTrackRanker();
    const tracks = [{ id: "one", plays: 1 }, { id: "two", plays: 2 }, { id: "three", plays: 1 }];
    if (sortTracksByPopularity(tracks, "plays").map(track => track.id).join() !== "two,one,three") {
      throw new Error("Unexpected popularity order");
    }
    const rankByMatch = track => track.id === "three" ? 2 : 1;
    if (sortByNumericRank(tracks, rankByMatch, track => track.plays).map(track => track.id).join() !== "three,two,one") {
      throw new Error("Unexpected catalog relevance order");
    }
    const queue = [{ id: "three" }, { id: "deleted" }, { id: "three" }];
    if (restoreCollectionOrder(tracks, queue).map(track => track.id).join() !== "three,one,two" ||
        collectionDuration([{ durationMs: 40_000 }, { durationMs: 35_000 }, { durationMs: "20" }]) !== 75_000) {
      throw new Error("Unexpected playlist order or duration");
    }
    const merged = buildPlaybackQueue([...tracks, { id: "spotify", platform: "spotify" }], 1, [{ id: "radio" }], false);
    if (merged.map(track => track.id).join() !== "two,three,spotify,one,radio") {
      throw new Error("Unexpected playback queue");
    }
    if (pickShuffledQueueTrack(tracks, "one", new Set(["two"]), null, () => 0)?.id !== "three" ||
        queueRemovalCursor(2, false, 4) !== 3 || queueRemovalCursor(2, true, -1) !== 2 ||
        previousTrackIndex(3, -1, 2, false) !== 1 || previousTrackIndex(3, 0, -1, true) !== 2) {
      throw new Error("Unexpected shuffle or removal cursor");
    }
    const ids = items => items.map(track => track.id).join();
    const [one, two, three] = tracks;
    if (ids(removeLibraryTrack(tracks, "two")) !== "one,three" ||
        ids(updatePlayHistory([one, two, one, three], one, 2)) !== "one,two" ||
        ids(toggleLibraryFavorite(tracks, two, (left, right) => left.id === right.id)) !== "one,three" ||
        ids(appendLibraryPage([one, two], [two, three])) !== "one,two,three") {
      throw new Error("Unexpected library or search paging order");
    }
    if (!matchesLibraryPhrase("киноспокойнаяночь", "спокойнаяночь", "кино", "группакрови") ||
        matchesLibraryPhrase("другаяночь", "спокойнаяночь", "кино", "группакрови") ||
        ids(selectDistinctLibraryItems([one], [one, two, two, three], track => track.id, 1)) !== "two") {
      throw new Error("Unexpected library phrase matching or radio track selection");
    }
    const { parseSyncedLyrics, activeLyricLine, selectLyrics, useLyricsDisplay } = await import("./assets/lyrics.js");
    const lyricsStyles = document.querySelector('link[href$="/lyrics.css"]')?.sheet;
    if (typeof useLyricsDisplay !== "function" || !lyricsStyles?.cssRules.length) {
      throw new Error("Lyrics display controls or stylesheet missing");
    }
    if (!document.querySelector('link[href$="/motion.css"]')?.sheet?.cssRules.length) {
      throw new Error("Interface animation stylesheet missing");
    }
    const lyrics = parseSyncedLyrics("[00:02.00]First line\n[00:04.50]Second line");
    if (activeLyricLine(lyrics, 1) !== -1 || lyrics[activeLyricLine(lyrics, 5)]?.text !== "Second line") {
      throw new Error("Unexpected lyrics timing");
    }
    const record = { trackName: "Fixture", artistName: "Artist", duration: 100 };
    const chosen = selectLyrics([{ ...record, plainLyrics: "Plain" },
      { ...record, syncedLyrics: "[00:01.00]Timed" }], "Fixture", "Artist", "", 100);
    if (chosen.status !== "synced" || activeLyricLine(chosen.lines, 2) !== 0 || activeLyricLine(lyrics, 5) !== 1) {
      throw new Error("Unexpected lyrics record or stale timing table");
    }
    if (window.__youtifyTestWidget) {
      const frame = document.createElement("iframe");
      const origin = "https://w.soundcloud.com";
      frame.className = "soundcloud-recording";
      frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
      frame.setAttribute("allow", "autoplay");
      frame.src = origin + "/player/?" + new URLSearchParams({ url: window.__youtifyTestWidget });
      await new Promise((resolve, reject) => {
        let matched = false;
        const send = (method, value) => frame.contentWindow?.postMessage(JSON.stringify({ method, value }), origin);
        const finish = error => {
          clearTimeout(timeout);
          clearInterval(probe);
          window.removeEventListener("message", message);
          frame.remove();
          if (error) reject(error);
          else resolve();
        };
        const message = event => {
          if (event.origin !== origin || event.source !== frame.contentWindow) return;
          let data;
          try { data = JSON.parse(event.data); } catch { return; }
          if (!matched && data.method === "getDuration" && Number(data.value) > 150000 && Number(data.value) < 158000) {
            matched = true;
            send("addEventListener", "playProgress");
            send("setVolume", 0);
            send("play");
          }
          if (matched && data.method === "playProgress" && Number(data.value?.currentPosition) > 0) {
            finish();
          }
        };
        const timeout = setTimeout(() => finish(new Error("SoundCloud widget did not play the verified recording")), 13_000);
        const probe = setInterval(() => send("getDuration"), 350);
        window.addEventListener("message", message);
        document.body.append(frame);
      });
    }
    const slot=await window.__TAURI__.core.invoke("show_queue",{
      tracks:Array.from({length:90},(_,i)=>["Pulse "+i,"Fixture"]),
      details:Array.from({length:90},(_,i)=>["Album "+i,180000]),current:65,labels:["QueueCheck","Search","Current","Empty"]
    });
    if(slot!==73)throw Error("Queue selection: "+slot);
    const moreSlot=await window.__TAURI__.core.invoke("show_queue",{tracks:[["First","Fixture"],["Second","Fixture"]],trackActions:true,labels:["MoreCheck","Search","Current","Empty"]});if(moreSlot!==3)throw Error("More selection: "+moreSlot);
    const foundSlot=await window.__TAURI__.core.invoke("show_queue",{tracks:[["Z","Fixture"],["A","Fixture"],["B","Fixture"]],details:[["Moon",180000],["Sun",90000],["Moon",45000]],sortLabels:["Default","Title","Artist","Album","Time"],trackActions:true,labels:["FinderCheck","Search","Current","Empty"]});if(foundSlot!==2)throw Error("Finder selection: "+foundSlot);
    const picked=await window.__TAURI__.core.invoke("show_queue",{tracks:[["Red",""],["Blue","Mix"]],picker:["",""],labels:["PickerCheck","Search","New","Empty"]});if(picked!==1)throw Error("Picker selection: "+picked);
    const accountSlot=await window.__TAURI__.core.invoke("show_queue",{tracks:[["First",""],["Second",""]],picker:["",""],current:0,profileActions:["My","Edit","More"],labels:["ProfilesCheck","Search","New","Empty"]});if(accountSlot!==1)throw Error("Profile selection: "+accountSlot);
    const chosenAction=await window.__TAURI__.core.invoke("track_actions",{title:"TrackCheck",artist:"Fixture",labels:["Play","Like","Playlist"]});if(chosenAction!==1)throw Error("Track menu: "+chosenAction);
    if(await window.__TAURI__.core.invoke("confirm_removal",{labels:["RemovalCheck","Fixture","3","","Cancel","Delete"]})!==false)throw Error("Unsafe removal default");
    const edited=await window.__TAURI__.core.invoke("playlist_editor",{name:"",cover:"",labels:["EditorCheck","Test","Cover","Name","Cancel","Save"]});if(edited?.[0]!==false||edited[1]!=="Fixture")throw Error("Editor failed");
    const avatar=await window.__TAURI__.core.invoke("playlist_editor",{name:"",cover:"",profile:[2,"Color"],labels:["AvatarCheck","Test","","Name","Cancel","Save"]});if(avatar?.[0]!==false||avatar[1]!=="Fixture"||avatar[2]!==0)throw Error("Avatar failed "+JSON.stringify(avatar));
    const video=document.createElement("video");
    video.muted=true;video.playsInline=true;
    document.body.append(video);
    video.src=new URL("clip.webm",window.__youtifyTestAudio).href;
    const videoStart=performance.now();
    await video.play();
    await new Promise((ok,bad)=>{
      const timer=setTimeout(()=>bad(Error("No video frames")),6000);
      video.ontimeupdate=()=>{if(video.videoWidth>0&&video.currentTime>0.1){clearTimeout(timer);ok()}};
    });
    video.pause();video.remove();
    await window.api.audioTiming("unavailable",600000+Math.round(performance.now()-videoStart));
    const audio = new Audio(window.__youtifyTestAudio);
    window.__youtifySmokePlayer = audio;
    const started = performance.now();
    await audio.play();
    await new Promise((resolve, reject) => {
      audio.addEventListener("timeupdate", () => { if (audio.currentTime > 0) resolve(); });
      audio.addEventListener("error", () => reject(audio.error), { once: true });
    });
    await window.api.audioTiming("playing", performance.now() - started);
  } catch (error) {
    console.error("Linux audio smoke test:", error);
    await window.api?.audioTiming("unavailable", 0);
  }
})();
}
