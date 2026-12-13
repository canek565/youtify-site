"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let source = fs.readFileSync(file, "utf8");
const artist = /require\("\.\.\/soundcloud-catalog\.cjs"\)\.listSoundCloudArtist\(query(?:, input => runNativeCatalog\(\["--soundcloud-artist-catalog"\], input\))?\);/;
const search = 'require("../soundcloud-catalog.cjs").searchSoundCloud(query, forPlayback === "soundcloud-official");';
if (!artist.test(source) || !source.includes(search)) throw new Error("Missing SoundCloud catalog handlers");
source = source.replace(artist, 'runNativeCatalog(["--soundcloud-catalog"], { mode: "artist", query });');
source = source.replace(search, 'runNativeCatalog(["--soundcloud-catalog"], { mode: "search", query, official: forPlayback === "soundcloud-official" });');
fs.writeFileSync(file, source);
