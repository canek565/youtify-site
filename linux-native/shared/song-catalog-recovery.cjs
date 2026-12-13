"use strict";

const fs = require("node:fs");
const file = process.argv[2];
const code = fs.readFileSync(file, "utf8");
const original = 'const search = songsOnly ? searchYouTubeMusic(query, true) : searchYouTubeCatalog(query);';
if (code.split(original).length !== 2) throw new Error("Missing song catalog lookup");

const lookup = `const search = songsOnly
    ? searchYouTubeMusic(query, true).catch(() => []).then(tracks => {
        if (tracks.length) return tracks;
        return searchYouTubeMusic(query).then(results =>
          results.filter(track => track.musicVideoType === "MUSIC_VIDEO_TYPE_ATV")
        );
      })
    : searchYouTubeCatalog(query);`;

fs.writeFileSync(file, code.replace(original, lookup));
