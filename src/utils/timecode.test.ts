import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSegmentFilename,
  formatBitrate,
  formatDurationCompact,
  formatFileSize,
  formatFps,
  formatTimecode,
  parseTimecode,
  sanitizeFilename,
  stripExtension,
} from './timecode';

test('formatTimecode handles minutes, hours, and millis', () => {
  assert.equal(formatTimecode(0), '00:00');
  assert.equal(formatTimecode(185), '03:05');
  assert.equal(formatTimecode(3661), '01:01:01');
  assert.equal(formatTimecode(12.34, { showMillis: true }), '00:12.34');
  assert.equal(formatTimecode(90, { alwaysHours: true }), '00:01:30');
});

test('parseTimecode parses valid strings and rejects invalid ones', () => {
  assert.equal(parseTimecode('04:30'), 270);
  assert.equal(parseTimecode('1:02:03'), 3723);
  assert.equal(parseTimecode('185.5'), 185.5);
  assert.equal(parseTimecode('03:75'), null);
  assert.equal(parseTimecode('abc'), null);
  assert.equal(parseTimecode(''), null);
});

test('formatDurationCompact formats clean human durations', () => {
  assert.equal(formatDurationCompact(45), '45s');
  assert.equal(formatDurationCompact(240), '4m');
  assert.equal(formatDurationCompact(255), '4m 15s');
  assert.equal(formatDurationCompact(3900), '1h 5m');
});

test('formatFileSize, formatFps, and formatBitrate produce crisp values', () => {
  assert.equal(formatFileSize(0), '0 B');
  assert.equal(formatFileSize(1536), '1.50 KB');
  assert.equal(formatFileSize(1024 * 1024 * 25.4), '25.4 MB');
  assert.equal(formatFps(29.98), '29.97 fps');
  assert.equal(formatFps(29.99), '30 fps');
  assert.equal(formatFps(23.97), '23.98 fps');
  assert.equal(formatFps(60), '60 fps');
  assert.equal(formatFps(null), '—');
  assert.equal(formatBitrate(5_200_000), '5.2 Mbps');
  assert.equal(formatBitrate(128_000), '128 kbps');
});

test('sanitizeFilename and buildSegmentFilename interpolate templates safely', () => {
  assert.equal(stripExtension('podcast.ep.12.mp4'), 'podcast.ep.12');
  assert.equal(sanitizeFilename('My Podcast: Ep #1 / Best?'), 'My_Podcast_Ep_#1_Best');
  assert.equal(
    buildSegmentFilename('{title}_part{part}_{start}-{end}', {
      baseName: 'My_Podcast',
      index: 2,
      totalCount: 12,
      title: 'Part 2',
      start: 240,
      end: 480,
      extension: '.mp4',
    }),
    'My_Podcast_part02_04m00s-08m00s.mp4'
  );
});
