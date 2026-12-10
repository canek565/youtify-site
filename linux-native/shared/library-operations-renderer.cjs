"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let source = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");

function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error("Library operation anchor missing: " + before);
  source = source.replace(before, after);
}

replace('queueRemovalCursor, previousTrackIndex }',
  'queueRemovalCursor, previousTrackIndex, removeLibraryTrack, updatePlayHistory, toggleLibraryFavorite, appendLibraryPage }');
replace(`    recentTracks: [
      track,
      ...currentState.userData.recentTracks.filter((item) => item.id !== track.id)
    ].slice(0, 30)`, '    recentTracks: updatePlayHistory(currentState.userData.recentTracks, track, 30)');
replace(`    const isLiked = state.userData.likedTracks.some((item) => sameLibraryRecording(item, track));
    const userData = {
      ...state.userData,
      likedTracks: isLiked ? state.userData.likedTracks.filter((item) => !sameLibraryRecording(item, track)) : [track, ...state.userData.likedTracks]
    };`, `    const userData = {
      ...state.userData,
      likedTracks: toggleLibraryFavorite(state.userData.likedTracks, track, sameLibraryRecording)
    };`);
replace(`    if (!playlist?.tracks.some(track => track.id === trackId)) return state;
    const updated = { ...playlist, tracks: playlist.tracks.filter(track => track.id !== trackId) };`,
  `    if (!playlist) return state;
    const tracks = removeLibraryTrack(playlist.tracks, trackId);
    if (tracks.length === playlist.tracks.length) return state;
    const updated = { ...playlist, tracks };`);
replace('changes.playlistTracks = state.playlistTracks.filter(track => track.id !== trackId);',
  'changes.playlistTracks = removeLibraryTrack(state.playlistTracks, trackId);');
replace('changes.playlistRadio = state.playlistRadio.filter(track => track.id !== trackId);',
  'changes.playlistRadio = removeLibraryTrack(state.playlistRadio, trackId);');
replace(`        const ids = new Set(state.spotifyResults.map(track => track.id));
        return {
          spotifyResults: rankTrackSearch(submittedQuery, [...state.spotifyResults, ...page.tracks.filter(track => !ids.has(track.id))]),`,
  `        return {
          spotifyResults: rankTrackSearch(submittedQuery, appendLibraryPage(state.spotifyResults, page.tracks)),`);
fs.writeFileSync(file, source);
