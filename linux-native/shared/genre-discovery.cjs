const fs=require("node:fs"),file=process.argv[2];
let t=fs.readFileSync(file,"utf8").replaceAll("\r\n","\n");
function edit(a,b){if(!t.includes(a))throw Error(a);t=t.replace(a,()=>b)}
edit("const extra = related.size ? await load([...related.keys()].slice(0, 6).map(id => names.get(id))) : { groups: [] };",`for (const group of initial.groups || []) {
        if (group.genre?.id) artistGenres.set(artistId(group.name), group.genre.id);
      }
      for (const row of signals) row[1] ||= artistGenres.get(row[0]) || 0;
      const topGenres = createMixPlanner(signals).tastes(3,true);
      const [extra, ...catalogs] = await Promise.all([
        related.size ? load([...related.keys()].slice(0,6).map(id => names.get(id))) : {groups:[]},
        ...topGenres.map(discoveryGenre => api.getRecommendations({
          discoveryGenre, offset: Math.floor(Math.random()*50)
        }).catch(()=>({tracks:[]})))
      ]);`);
edit("row[1] = artistGenres.get(row[0]) || row[1];","row[1] ||= artistGenres.get(row[0]) || 0;");
edit("const add = (track, liked = false) => {","const add = (track, liked = false, catalogGenre = 0) => {");
edit("const genre = track.mixGenre?.id || artistGenres.get(artist) || 0;","const genre = track.mixGenre?.id || catalogGenre || artistGenres.get(artist) || 0;");
edit("set({ homeMix: supermix.slice(0, 12), discoveryMixes });",`catalogs.forEach((catalog,i) => {
        for (const track of catalog?.tracks || []) add(track,false,topGenres[i]);
      });
      const homeMix = select(12,4,Math.floor(Math.random()*4294967296));
      set({ homeMix: homeMix.length ? homeMix : supermix.slice(0,12), discoveryMixes });`);
fs.writeFileSync(file,t);
