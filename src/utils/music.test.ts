import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseYouTubeUrl,
  parseSpotifyUrl,
  parseAppleMusicUrl,
  parseDeezerUrl,
  parseTidalUrl,
  parseAnyMusicUrl,
  formatTime,
  parseTimeOffsetToSeconds,
  isSameTrackUrl,
  PRESET_COSMIC_TRACKS
} from './music';

test('parseYouTubeUrl correctly parses standard watch video URL', () => {
  const result = parseYouTubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(result.type, 'video');
  assert.equal(result.videoId, 'dQw4w9WgXcQ');
  assert.equal(result.isMusic, false);
});

test('parseYouTubeUrl detects YouTube Music URLs', () => {
  const result = parseYouTubeUrl('https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=PL999');
  assert.equal(result.type, 'video');
  assert.equal(result.videoId, 'dQw4w9WgXcQ');
  assert.equal(result.playlistId, 'PL999');
  assert.equal(result.isMusic, true);
});

test('parseYouTubeUrl parses shorts, live, and start timestamps', () => {
  const shorts = parseYouTubeUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ');
  assert.equal(shorts.type, 'video');
  assert.equal(shorts.videoId, 'dQw4w9WgXcQ');

  const live = parseYouTubeUrl('https://www.youtube.com/live/4xDzrJKXOOY?t=1m30s');
  assert.equal(live.type, 'video');
  assert.equal(live.videoId, '4xDzrJKXOOY');
  assert.equal(live.startSeconds, 90);

  const any = parseAnyMusicUrl('https://youtu.be/dQw4w9WgXcQ?t=45');
  assert.equal(any.platform, 'youtube');
  assert.ok(any.embedUrl?.includes('&start=45'));
  assert.equal(parseTimeOffsetToSeconds('1h2m3s'), 3723);
  assert.equal(isSameTrackUrl('https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&enablejsapi=1&start=45', 'https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&enablejsapi=1'), true);
});

test('parseYouTubeUrl correctly parses short youtu.be URL', () => {
  const result = parseYouTubeUrl('https://youtu.be/dQw4w9WgXcQ');
  assert.equal(result.type, 'video');
  assert.equal(result.videoId, 'dQw4w9WgXcQ');
});

test('parseYouTubeUrl correctly parses playlist URL', () => {
  const result = parseYouTubeUrl('https://www.youtube.com/playlist?list=PLrEnWoR732-CYG6Gq_3JomXv9A9N3R-Xb');
  assert.equal(result.type, 'playlist');
  assert.equal(result.playlistId, 'PLrEnWoR732-CYG6Gq_3JomXv9A9N3R-Xb');
});

test('parseYouTubeUrl handles invalid URLs gracefully', () => {
  assert.equal(parseYouTubeUrl('').type, 'invalid');
  assert.equal(parseYouTubeUrl('https://example.com/not-youtube').type, 'invalid');
});

test('parseSpotifyUrl parses web tracks, albums, playlists, artists, and URIs', () => {
  const track = parseSpotifyUrl('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT');
  assert.equal(track.type, 'track');
  assert.ok(track.embedUrl?.includes('embed/track/4cOdK2wGLETKBW3PvgPWqT'));

  const intl = parseSpotifyUrl('https://open.spotify.com/intl-pt/album/3B61k401rhLhy6q1947ZSS');
  assert.equal(intl.type, 'album');
  assert.ok(intl.embedUrl?.includes('embed/album/3B61k401rhLhy6q1947ZSS'));

  const artist = parseSpotifyUrl('https://open.spotify.com/artist/0TnOYISbd1XYRBk9myaseg');
  assert.equal(artist.type, 'artist');
  assert.ok(artist.embedUrl?.includes('embed/artist/0TnOYISbd1XYRBk9myaseg'));

  const uri = parseSpotifyUrl('spotify:playlist:37i9dQZF1DX1n9whJfsYPt');
  assert.equal(uri.type, 'playlist');
  assert.ok(uri.embedUrl?.includes('embed/playlist/37i9dQZF1DX1n9whJfsYPt'));
});

test('parseAppleMusicUrl converts music.apple.com links to embed URLs', () => {
  const res = parseAppleMusicUrl('https://music.apple.com/us/album/interstellar/1533984092?i=1533984095');
  assert.equal(res.platform, 'apple');
  assert.equal(res.itemType, 'track');
  assert.equal(res.embedUrl, 'https://embed.music.apple.com/us/album/interstellar/1533984092?i=1533984095');
});

test('parseDeezerUrl and parseTidalUrl parse links cleanly', () => {
  const dz = parseDeezerUrl('https://www.deezer.com/br/track/3135556');
  assert.equal(dz.platform, 'deezer');
  assert.equal(dz.embedUrl, 'https://widget.deezer.com/widget/dark/track/3135556');

  const td = parseTidalUrl('https://tidal.com/browse/album/77610756');
  assert.equal(td.platform, 'tidal');
  assert.equal(td.embedUrl, 'https://embed.tidal.com/albums/77610756?layout=gridify');
});

test('parseAnyMusicUrl auto-detects Spotify, Apple Music, YouTube Music, SoundCloud, Deezer, Tidal', () => {
  assert.equal(parseAnyMusicUrl('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT').platform, 'spotify');
  assert.equal(parseAnyMusicUrl('https://music.youtube.com/watch?v=dQw4w9WgXcQ').platform, 'ytmusic');
  assert.equal(parseAnyMusicUrl('https://music.apple.com/us/album/test/123456').platform, 'apple');
  assert.equal(parseAnyMusicUrl('https://soundcloud.com/artist/track').platform, 'soundcloud');
  assert.equal(parseAnyMusicUrl('https://www.deezer.com/track/12345').platform, 'deezer');
  assert.equal(parseAnyMusicUrl('https://tidal.com/browse/track/12345').platform, 'tidal');
  assert.equal(parseAnyMusicUrl('https://example.com/nope').platform, 'invalid');
});

test('formatTime formats seconds properly to mm:ss', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(65), '1:05');
  assert.equal(formatTime(125), '2:05');
  assert.equal(formatTime(600), '10:00');
  assert.equal(formatTime(-10), '0:00');
});

test('PRESET_COSMIC_TRACKS contains valid default tracks', () => {
  assert.ok(PRESET_COSMIC_TRACKS.length >= 3);
  assert.ok(PRESET_COSMIC_TRACKS[0].title.length > 0);
  assert.ok(
    PRESET_COSMIC_TRACKS.every(t => t.url.startsWith('https://') || t.url.startsWith('/') || t.url.startsWith('./'))
  );
});
