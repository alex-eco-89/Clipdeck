import test from 'node:test';
import assert from 'node:assert/strict';
import {
  neutralizeFormulaInjection,
  safeJsonParse,
  sanitizeExportSettings,
  sanitizeSegments,
  stripUnsafeChars,
  validateMediaFile,
} from './security';
import { buildSegmentFilename, ensureUniqueFilename, sanitizeFilename } from './timecode';
import { buildChaptersText, buildCsvCueSheet } from './exportTools';
import { DEFAULT_EXPORT_SETTINGS } from './storage';
import type { ClipSegment } from '../types';

test('safeJsonParse strips prototype-pollution keys', () => {
  const parsed = safeJsonParse<Record<string, unknown>>(
    '{"name":"ok","__proto__":{"polluted":true},"constructor":{"bad":1}}'
  );
  assert.ok(parsed);
  assert.equal(parsed.name, 'ok');
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(parsed, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(parsed, 'constructor'), false);
});

test('stripUnsafeChars removes control and bidi override chars', () => {
  const dirty = 'podcast\u202Egpj.exe\x00\x07';
  const clean = stripUnsafeChars(dirty);
  assert.equal(clean.includes('\u202e'), false);
  assert.equal(clean.includes('\x00'), false);
});

test('sanitizeFilename blocks path traversal and Windows reserved names', () => {
  assert.equal(sanitizeFilename('../../etc/passwd'), 'etcpasswd');
  assert.equal(sanitizeFilename('CON'), 'clip_CON');
  assert.equal(sanitizeFilename('aux.mp4'), 'clip_aux.mp4');
});

test('ensureUniqueFilename appends numeric suffix on collisions', () => {
  const used = new Set<string>();
  assert.equal(ensureUniqueFilename('clip.mp4', used), 'clip.mp4');
  assert.equal(ensureUniqueFilename('clip.mp4', used), 'clip_2.mp4');
  assert.equal(ensureUniqueFilename('CLIP.MP4', used), 'CLIP_3.MP4');
});

test('buildSegmentFilename sanitizes extension cleanly', () => {
  const name = buildSegmentFilename('{title}_part{part}', {
    baseName: 'My Ep 1',
    index: 2,
    totalCount: 10,
    title: 'Intro',
    start: 0,
    end: 180,
    extension: '.mp4',
  });
  assert.equal(name, 'My_Ep_1_part02.mp4');
});

test('validateMediaFile rejects empty and non-media files', () => {
  const empty = new File([], 'test.mp4', { type: 'video/mp4' });
  assert.equal(validateMediaFile(empty).ok, false);

  const html = new File(['<script>alert(1)</script>'], 'evil.html', { type: 'text/html' });
  assert.equal(validateMediaFile(html).ok, false);

  const valid = new File([new Uint8Array(16)], 'ep1.mp4', { type: 'video/mp4' });
  assert.equal(validateMediaFile(valid).ok, true);
});

test('sanitizeExportSettings enforces palette/theme/destination allowlists and numeric bounds', () => {
  const clean = sanitizeExportSettings(
    { palette: 'invalid', theme: 'hacker', saveDestination: 'root', batchDelayMs: 999999, defaultDurationSec: -10 },
    DEFAULT_EXPORT_SETTINGS
  );
  assert.equal(clean.palette, 'studio');
  assert.equal(clean.theme, 'dark');
  assert.equal(clean.saveDestination, 'gallery');
  assert.equal(clean.batchDelayMs, DEFAULT_EXPORT_SETTINGS.batchDelayMs);
  assert.equal(clean.defaultDurationSec, DEFAULT_EXPORT_SETTINGS.defaultDurationSec);
});

test('sanitizeSegments clamps bounds and drops invalid rows', () => {
  const res = sanitizeSegments(
    [
      { id: 'bad/id', title: 'Clip A', start: -5, end: 20, selected: true, note: 'hi' },
      { id: 's2', title: 'Too short', start: 5, end: 5.1 },
      { id: 's3', title: 'Clip B', start: 20, end: 500, selected: false, note: '' },
    ],
    60
  );
  assert.equal(res.length, 2);
  assert.equal(res[0].start, 0);
  assert.equal(res[1].end, 60);
});

test('neutralizeFormulaInjection and chapter/CSV exports guard spreadsheet formulas', () => {
  assert.equal(neutralizeFormulaInjection('=SUM(A1)'), "'=SUM(A1)");
  const segs: ClipSegment[] = [
    {
      id: '1',
      index: 1,
      title: '=HYPERLINK("http://evil")',
      start: 0,
      end: 15,
      selected: true,
      status: 'idle',
      progress: 0,
      exportedBytes: null,
      exportedFilename: null,
      actualStart: null,
      actualEnd: null,
      errorMessage: null,
      note: '+cmd',
    },
  ];
  const ch = buildChaptersText(segs, 60);
  assert.ok(ch.includes("00:00 '=HYPERLINK"));
  const csv = buildCsvCueSheet(segs);
  assert.ok(csv.includes('"\'=HYPERLINK'));
  assert.ok(csv.includes('"\'+cmd"'));
});
