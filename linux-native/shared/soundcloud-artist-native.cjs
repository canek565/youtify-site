"use strict";

const fs = require("node:fs");
const file = process.argv[2];
const source = fs.readFileSync(file, "utf8");
const before = '.listSoundCloudArtist(query);';
if (!source.includes(before)) throw new Error("Missing SoundCloud artist catalog handler");
fs.writeFileSync(file, source.replace(before, '.listSoundCloudArtist(query, input => runNativeCatalog(["--soundcloud-artist-catalog"], input));'));
