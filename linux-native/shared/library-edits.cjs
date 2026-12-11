"use strict";

const fs = require("node:fs");
const bundle = process.argv[2];
let source = fs.readFileSync(bundle, "utf8").replaceAll("\r\n", "\n");
function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Missing library edit anchor " + before);
  source = source.replace(before, after);
}
replace("import { pickRecommendationItems,", "import { updateLibraryItem, deleteLibraryItem, toggleLibrarySubscription, playlistEditTargets, pickRecommendationItems,");
replace('  const profiles = currentState.profiles.map(\n    (profile) => profile.id === currentState.activeProfileId ? { ...profile, recentTracks: userData.recentTracks } : profile\n  );',
  '  const profiles = updateLibraryItem(currentState.profiles, currentState.activeProfileId,\n    profile => ({ ...profile, recentTracks: userData.recentTracks }));');
replace('    const profiles = state.profiles.map(\n      (profile) => profile.id === id2 ? { ...profile, ...patch } : profile\n    );',
  '    const profiles = updateLibraryItem(state.profiles, id2, profile => ({ ...profile, ...patch }));');
replace('    const profiles = state.profiles.map(\n      (profile) => profile.id === state.activeProfileId ? { ...profile, likedTracks: userData.likedTracks } : profile\n    );',
  '    const profiles = updateLibraryItem(state.profiles, state.activeProfileId, profile => ({ ...profile, likedTracks: userData.likedTracks }));');
replace('const profiles = state.profiles.filter(profile => profile.id !== id);',
  'const profiles = deleteLibraryItem(state.profiles, id);');
replace([
  '    const subscribed = followed.some(item => sameSubscription(item, artist));',
  '    const { id, name, artwork, popularity, trackIds, externalUrl } = artist;',
  '    const subscribedArtists = subscribed',
  '      ? followed.filter(item => !sameSubscription(item, artist))',
  '      : [...followed, { id, name, artwork, popularity, trackIds, externalUrl }];',
  '    const profiles = state.profiles.map(profile => profile.id === state.activeProfileId ? { ...profile, subscribedArtists } : profile);'
].join("\n"), [
  '    const { id, name, artwork, popularity, trackIds, externalUrl } = artist;',
  '    const subscribedArtists = toggleLibrarySubscription(followed, { id, name, artwork, popularity, trackIds, externalUrl }, sameSubscription);',
  '    const profiles = updateLibraryItem(state.profiles, state.activeProfileId, profile => ({ ...profile, subscribedArtists }));'
].join("\n"));
replace('  addTrackToPlaylist: (playlistId, track) => set((state) => {\n    const playlists = state.playlists.map(\n      (playlist) => playlist.id === playlistId ? { ...playlist, tracks: mergeLibraryTracks([...playlist.tracks, track]) } : playlist\n    );',
  '  addTrackToPlaylist: (playlistId, track) => set((state) => {\n' +
  '    const targets = playlistEditTargets(0, playlistId, state.selectedPlaylist?.id, state.playlistId);\n' +
  '    const playlists = updateLibraryItem(state.playlists, playlistId,\n' +
  '      playlist => ({ ...playlist, tracks: mergeLibraryTracks([...playlist.tracks, track]) }));');
replace('selectedPlaylist: state.selectedPlaylist?.id === playlistId ? playlist : state.selectedPlaylist,\n      playlistTracks: state.playlistId === playlistId ? mergeLibraryTracks([...state.playlistTracks, track]) : state.playlistTracks',
  'selectedPlaylist: targets.refreshView ? playlist : state.selectedPlaylist,\n      playlistTracks: targets.refreshQueue ? mergeLibraryTracks([...state.playlistTracks, track]) : state.playlistTracks');
const sameUpdate = '    const playlists = state.playlists.map(item => item.id === playlistId ? updated : item);';
if (source.split(sameUpdate).length !== 3) throw new Error("Missing two playlist replacement anchors");
source = source.replaceAll(sameUpdate, '    const playlists = updateLibraryItem(state.playlists, playlistId, () => updated);');
replace('    if (state.selectedPlaylist?.id === playlistId) changes.selectedPlaylist = updated;\n    if (state.playlistId === playlistId) {',
  '    const targets = playlistEditTargets(1, playlistId, state.selectedPlaylist?.id, state.playlistId);\n' +
  '    if (targets.refreshView) changes.selectedPlaylist = updated;\n    if (targets.refreshQueue) {');
replace('    const tracks = movePlaylistTrack(playlist.tracks, fromId, targetId, after);',
  '    const targets = playlistEditTargets(2, playlistId, state.selectedPlaylist?.id, state.playlistId);\n' +
  '    const tracks = movePlaylistTrack(playlist.tracks, fromId, targetId, after);');
replace('selectedPlaylist: state.selectedPlaylist?.id === playlistId ? updated : state.selectedPlaylist,\n      ...(state.playlistId === playlistId ? { playlistTracks: tracks, shuffle: false, playlistShuffleStartId: null } : {})',
  'selectedPlaylist: targets.refreshView ? updated : state.selectedPlaylist,\n' +
  '      ...(targets.refreshQueue ? { playlistTracks: tracks } : {}),\n' +
  '      ...(targets.cancelShuffle ? { shuffle: false, playlistShuffleStartId: null } : {})');
replace('    const playlists = state.playlists.map(\n      (playlist) => playlist.id === playlistId ? { ...playlist, ...patch } : playlist\n    );',
  '    const targets = playlistEditTargets(3, playlistId, state.selectedPlaylist?.id, state.playlistId);\n' +
  '    const playlists = updateLibraryItem(state.playlists, playlistId, playlist => ({ ...playlist, ...patch }));');
replace('selectedPlaylist: state.selectedPlaylist?.id === playlistId ? playlists.find((playlist) => playlist.id === playlistId) || null : state.selectedPlaylist',
  'selectedPlaylist: targets.refreshView ? playlists.find(playlist => playlist.id === playlistId) || null : state.selectedPlaylist');
replace('    const playlists = state.playlists.filter((playlist) => playlist.id !== playlistId);',
  '    const targets = playlistEditTargets(4, playlistId, state.selectedPlaylist?.id, state.playlistId);\n' +
  '    const playlists = deleteLibraryItem(state.playlists, playlistId);');
replace('selectedPlaylist: state.selectedPlaylist?.id === playlistId ? null : state.selectedPlaylist',
  'selectedPlaylist: targets.refreshView ? null : state.selectedPlaylist');
fs.writeFileSync(bundle, source);
