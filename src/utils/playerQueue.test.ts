import test from 'node:test';
import assert from 'node:assert/strict';
import { nextQueueTrack, removeQueueTrack, moveQueueTrack } from './playerQueue';
import { parseAnyMusicUrl, parseYouTubeUrl, isSameTrackUrl, formatTime } from './music';

const ids = ['a','b','c'];
test('repeat off stops at end; repeat one restarts only automatic advancement', () => {
  assert.deepEqual(nextQueueTrack(ids, 'c', { automatic: true, repeat: 'off', shuffle: false }), { kind: 'stop' });
  assert.deepEqual(nextQueueTrack(ids, 'b', { automatic: true, repeat: 'one', shuffle: false }), { kind: 'restart' });
  assert.deepEqual(nextQueueTrack(ids, 'b', { automatic: false, repeat: 'one', shuffle: false }), { kind: 'play', id: 'c' });
});
test('shuffle never repeats the selected track, even when a random sample is zero', () => {
  assert.deepEqual(nextQueueTrack(ids, 'a', { automatic: false, repeat:'all', shuffle: true, random:()=>0 }), { kind:'play', id:'b' });
  assert.deepEqual(nextQueueTrack(ids, 'c', { automatic: false, repeat:'all', shuffle: true, random:()=>0.99 }), { kind:'play', id:'b' });
});
test('reordering and deletion preserve the active ID or choose its closest successor', () => {
  assert.equal(removeQueueTrack(ids,'b','a'),'b');
  assert.equal(removeQueueTrack(ids,'b','b'),'c');
  assert.equal(removeQueueTrack(ids,'c','c'),'b');
  assert.deepEqual(moveQueueTrack(ids.map(id=>({id})), 'b', 1).map(t=>t.id), ['a','c','b']);
});
test('provider allowlist rejects lookalike URLs, credentials and unrelated paths',()=>{
  for (const url of ['https://youtube.com.evil.test/watch?v=abcdefghijk','https://example.test/watch?v=abcdefghijk','https://open.spotify.com.evil.test/embed/track/a','https://evil.test/?list=PL123','https://other.test/?url=https://music.apple.com/us/foo','https://user@open.spotify.com/track/a']) assert.equal(parseAnyMusicUrl(url).platform,'invalid',url);
  assert.equal(parseYouTubeUrl('https://youtube.com/watch?feature=share&v=abcdefghijk').videoId,'abcdefghijk');
  assert.equal(parseAnyMusicUrl('https://open.spotify.com/embed/track/abc').embedUrl,'https://open.spotify.com/embed/track/abc?utm_source=generator&theme=0');
});
test('URL normalization ignores volatile params and rejects non-finite display durations',()=>{
  assert.ok(isSameTrackUrl('https://youtube.com/embed/abcdefghijk?start=200&autoplay=1&enablejsapi=1','https://youtube.com/embed/abcdefghijk?enablejsapi=1&autoplay=0'));
  assert.equal(formatTime(Infinity),'0:00');
});
