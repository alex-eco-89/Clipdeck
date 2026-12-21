import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCustomSegment,
  estimateSegmentBytes,
  generateAutoSegments,
  generateSmartSegments,
  mergeSegmentWithNext,
  snapTimeToKeyframe,
  splitSegmentAtTime,
  updateSegmentBounds,
} from './segments';

test('generateAutoSegments splits a 16-minute podcast into 4-minute segments', () => {
  const segs = generateAutoSegments(960, { targetDurationSec: 240 });
  assert.equal(segs.length, 4);
  assert.equal(segs[0].start, 0);
  assert.equal(segs[0].end, 240);
  assert.equal(segs[3].start, 720);
  assert.equal(segs[3].end, 960);
});

test('generateAutoSegments absorbs short trailing tail when within minTailSec', () => {
  // 12m 20s split by 4m with 45s tail threshold => 3 segments (last is 4m 20s)
  const segs = generateAutoSegments(740, { targetDurationSec: 240, minTailSec: 45 });
  assert.equal(segs.length, 3);
  assert.equal(segs[2].start, 480);
  assert.equal(segs[2].end, 740);
});

test('generateAutoSegments applies context overlap after the first segment', () => {
  const segs = generateAutoSegments(600, { targetDurationSec: 200, overlapSec: 5 });
  assert.equal(segs.length, 3);
  assert.equal(segs[0].start, 0);
  assert.equal(segs[1].start, 195);
  assert.equal(segs[2].start, 395);
});

test('snapTimeToKeyframe honors expand vs shrink policies', () => {
  const keyframes = [0, 4, 8, 12, 16, 20];
  assert.equal(snapTimeToKeyframe(9.5, keyframes, 'start', 'expand', 24), 8);
  assert.equal(snapTimeToKeyframe(9.5, keyframes, 'end', 'expand', 24), 12);
  assert.equal(snapTimeToKeyframe(9.5, keyframes, 'start', 'shrink', 24), 12);
  assert.equal(snapTimeToKeyframe(9.5, keyframes, 'end', 'shrink', 24), 8);
});

test('generateSmartSegments places cuts near quiet pauses inside [min, max]', () => {
  // 60s total with quiet dips at 21s and 41s
  const peaks = Array.from({ length: 120 }, (_, i) => {
    const t = i * 0.5;
    if ((t >= 20 && t <= 22) || (t >= 40 && t <= 42)) return 0.02;
    return 0.78;
  });

  const segs = generateSmartSegments(60, {
    peaks,
    minDurationSec: 16,
    maxDurationSec: 26,
    targetDurationSec: 20,
  });

  assert.equal(segs.length, 3);
  assert.ok(segs[0].end >= 19.5 && segs[0].end <= 22.5, `Expected pause near 21s, got ${segs[0].end}`);
  assert.ok(segs[1].end >= 39.5 && segs[1].end <= 42.5, `Expected pause near 41s, got ${segs[1].end}`);
});

test('splitSegmentAtTime and mergeSegmentWithNext round-trip cleanly', () => {
  const initial = generateAutoSegments(600, { targetDurationSec: 300 });
  const split = splitSegmentAtTime(initial, 150);
  assert.equal(split.length, 3);
  assert.equal(split[0].start, 0);
  assert.equal(split[0].end, 150);
  assert.equal(split[1].start, 150);
  assert.equal(split[1].end, 300);

  const merged = mergeSegmentWithNext(split, split[0].id);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].start, 0);
  assert.equal(merged[0].end, 300);
});

test('updateSegmentBounds clamps values safely and addCustomSegment sorts by start time', () => {
  const initial = generateAutoSegments(300, { targetDurationSec: 300 });
  const updated = updateSegmentBounds(initial, initial[0].id, -10, 999, 300);
  assert.equal(updated[0].start, 0);
  assert.equal(updated[0].end, 300);

  const added = addCustomSegment(initial, 10, 50, 300, 'Highlight');
  assert.equal(added.length, 2);
  assert.equal(added[1].title, 'Highlight');
  assert.equal(estimateSegmentBytes(0, 150, 300, 1000), 500);
});
