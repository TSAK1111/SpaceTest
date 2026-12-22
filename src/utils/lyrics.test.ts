import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseLRC,
  buildTimedLyricsFromPlain,
  getActiveLyricLine,
  getPlanetLyricAccent,
  parseTrackTitleArtist,
  normalizeMatchText,
  scoreLyricsCandidate,
  findMatchedLyricTime,
  isPlaceholderTrackTitle,
  buildLyricsCacheKey,
  PRESET_TRACK_LYRICS
} from './lyrics';

test('parseLRC parses standard and multi-timestamp LRC lines sorted by time', () => {
  const sample = `[ti:Test Song]
[00:10.50]Second line
[00:02.00][00:25.25]First and chorus
[00:15.125]Third line`;
  const parsed = parseLRC(sample);
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].text, 'First and chorus');
  assert.ok(Math.abs(parsed[0].time - 2.0) < 0.01);
  assert.equal(parsed[1].text, 'Second line');
  assert.ok(Math.abs(parsed[1].time - 10.5) < 0.01);
  assert.equal(parsed[2].text, 'Third line');
  assert.ok(Math.abs(parsed[2].time - 15.125) < 0.01);
  assert.equal(parsed[3].text, 'First and chorus');
  assert.ok(Math.abs(parsed[3].time - 25.25) < 0.01);
});

test('getActiveLyricLine returns prev, current, next, and normalized progress', () => {
  const lines = [
    { time: 5, text: 'Line A' },
    { time: 15, text: 'Line B' },
    { time: 25, text: 'Line C' }
  ];

  const before = getActiveLyricLine(lines, 1);
  assert.equal(before.current, null);
  assert.equal(before.next?.text, 'Line A');

  const mid = getActiveLyricLine(lines, 20);
  assert.equal(mid.prev?.text, 'Line A');
  assert.equal(mid.current?.text, 'Line B');
  assert.equal(mid.next?.text, 'Line C');
  assert.ok(Math.abs(mid.progress - 0.5) < 0.01);

  const last = getActiveLyricLine(lines, 30);
  assert.equal(last.current?.text, 'Line C');
  assert.equal(last.next, null);
  assert.ok(last.progress > 0 && last.progress <= 1);
});

test('buildTimedLyricsFromPlain creates evenly distributed timed lyrics', () => {
  const res = buildTimedLyricsFromPlain('Alpha\nBeta\n\nGamma', 60);
  assert.equal(res.length, 3);
  assert.equal(res[0].time, 0);
  assert.equal(res[1].time, 20);
  assert.equal(res[2].time, 40);
});

test('PRESET_TRACK_LYRICS parse into valid non-empty synced sequences', () => {
  for (const key of ['preset-1', 'preset-2', 'preset-3']) {
    const parsed = parseLRC(PRESET_TRACK_LYRICS[key]);
    assert.ok(parsed.length >= 8, `Expected >= 8 lyric lines for ${key}`);
  }
});

test('getPlanetLyricAccent returns distinct accent colors for planets', () => {
  const earth = getPlanetLyricAccent('earth');
  const mars = getPlanetLyricAccent('mars');
  assert.notEqual(earth.primary, mars.primary);
  assert.ok(earth.glow.startsWith('rgba('));
});

test('parseTrackTitleArtist strips filename noise and splits Artist - Title', () => {
  const res = parseTrackTitleArtist('01 - Daft_Punk - Instant Crush [320kbps].mp3');
  assert.equal(res.artist, 'Daft Punk');
  assert.equal(res.title, 'Instant Crush');
});

test('parseTrackTitleArtist cleans YouTube official video tags and Topic/VEVO authors', () => {
  const yt = parseTrackTitleArtist(
    'The Weeknd - Blinding Lights (Official Video) feat. Someone | 4K',
    'TheWeekndVEVO'
  );
  assert.equal(yt.artist, 'TheWeeknd');
  assert.equal(yt.title, 'Blinding Lights');

  const topic = parseTrackTitleArtist('Time (Remastered)', 'Pink Floyd - Topic');
  assert.equal(topic.artist, 'Pink Floyd');
  assert.equal(topic.title, 'Time');

  const keepVersion = parseTrackTitleArtist('Starman - Remastered', 'David Bowie');
  assert.equal(keepVersion.artist, 'David Bowie');
  assert.equal(keepVersion.title, 'Starman - Remastered');
});

test('scoreLyricsCandidate ranks exact synced match above karaoke/cover versions', () => {
  const exact = scoreLyricsCandidate(
    { trackName: 'Starman', artistName: 'David Bowie', duration: 254, syncedLyrics: '[00:10.00]Hello' },
    'Starman',
    'David Bowie',
    255
  );
  const karaoke = scoreLyricsCandidate(
    { trackName: 'Starman (Karaoke Version)', artistName: 'Tribute Band', duration: 250, syncedLyrics: '[00:10.00]Hello' },
    'Starman',
    'David Bowie',
    255
  );
  assert.ok(exact > karaoke + 60);
  assert.equal(normalizeMatchText('Café!'), 'cafe');
});

test('findMatchedLyricTime locates timestamp of a heard phrase across lyric lines', () => {
  const lines = [
    { time: 12.5, text: 'There is a starman waiting in the sky' },
    { time: 18.0, text: 'He would like to come and meet us' },
    { time: 24.5, text: 'But he thinks he would blow our minds' }
  ];
  const matched = findMatchedLyricTime(lines, 'waiting in the sky he would like');
  assert.equal(matched, 12.5);
});

test('isPlaceholderTrackTitle and structural section tag filtering behave cleanly', () => {
  assert.equal(isPlaceholderTrackTitle('Spotify · TRACK', 'Spotify Stream'), true);
  assert.equal(isPlaceholderTrackTitle('Arquivo Local', 'Arquivo Local'), true);
  assert.equal(isPlaceholderTrackTitle('Interstellar', 'Hans Zimmer'), false);
  assert.equal(buildLyricsCacheKey('Starman!', 'David Bowie'), 'starman|david bowie');

  const parsed = parseLRC('[00:01.00][Intro]\n[00:05.00]Hello universe\n[00:10.00][Chorus]');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].text, 'Hello universe');
});


