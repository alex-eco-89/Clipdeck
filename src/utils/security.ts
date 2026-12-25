/**
 * Security utilities for local-first media validation, safe JSON parsing,
 * filename hygiene, and chapter/text export sanitization.
 */
import type {
  BoundaryPolicy,
  ClipSegment,
  ExportSettings,
  OutputContainer,
  SaveDestination,
  SplitMode,
  ThemeMode,
  ThemePalette,
} from '../types';

export const ALLOWED_OUTPUT_CONTAINERS: readonly OutputContainer[] = [
  'original',
  'mp4',
  'mov',
  'webm',
  'mkv',
  'm4a',
  'wav',
  'mp3',
];

export const ALLOWED_BOUNDARY_POLICIES: readonly BoundaryPolicy[] = ['expand', 'shrink'];
export const ALLOWED_SPLIT_MODES: readonly SplitMode[] = ['fixed', 'smart'];
export const ALLOWED_THEME_MODES: readonly ThemeMode[] = ['dark', 'light'];
export const ALLOWED_SAVE_DESTINATIONS: readonly SaveDestination[] = [
  'gallery',
  'downloads',
  'music',
  'choose',
  'share',
];
export const ALLOWED_THEME_PALETTES: readonly ThemePalette[] = [
  'studio',
  'ios',
  'oneui',
  'coloros',
  'amber',
  'rose',
];

const ALLOWED_MEDIA_EXTENSIONS = new Set([
  '.mp4',
  '.m4v',
  '.mov',
  '.mkv',
  '.webm',
  '.m4a',
  '.mp3',
  '.wav',
  '.flac',
  '.ogg',
  '.oga',
  '.opus',
  '.aac',
  '.ts',
  '.mts',
  '.m2ts',
  '.3gp',
]);

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const MAX_IMPORTED_SEGMENTS = 500;
export const MAX_TEXT_LENGTH = 160;
export const MAX_NOTE_LENGTH = 400;
export const MAX_TEMPLATE_LENGTH = 80;
export const MAX_JSON_IMPORT_BYTES = 1_048_576; // 1 MB cap for imported project plans

/**
 * Strips prototype-pollution keys during JSON parsing.
 */
export function safeJsonParse<T = unknown>(raw: string): T | null {
  try {
    return JSON.parse(raw, (key, value) => {
      if (FORBIDDEN_KEYS.has(key)) return undefined;
      return value;
    }) as T;
  } catch {
    return null;
  }
}

/**
 * Strips invisible control characters and Unicode bidi override chars
 * that can disguise filenames or UI labels.
 */
export function stripUnsafeChars(input: string, maxLen = MAX_TEXT_LENGTH): string {
  return String(input ?? '')
    .replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .trim()
    .slice(0, maxLen);
}

/**
 * Validates that a user-selected File looks like a plausible non-empty media file.
 */
export function validateMediaFile(file: File): { ok: true } | { ok: false; reason: string } {
  if (!file || typeof file.size !== 'number') {
    return { ok: false, reason: 'Invalid file object.' };
  }
  if (file.size <= 0) {
    return { ok: false, reason: 'This file appears to be empty (0 bytes).' };
  }
  const lower = (file.name || '').toLowerCase();
  const dot = lower.lastIndexOf('.');
  const ext = dot > 0 ? lower.slice(dot) : '';
  const mime = (file.type || '').toLowerCase();

  const hasValidMime = mime.startsWith('video/') || mime.startsWith('audio/');
  const hasValidExt = ALLOWED_MEDIA_EXTENSIONS.has(ext);

  if (!hasValidMime && !hasValidExt) {
    return {
      ok: false,
      reason: 'Unsupported file type. Choose an MP4, MOV, WebM, MKV, M4A, MP3, WAV, FLAC, OGG, or AAC file.',
    };
  }
  return { ok: true };
}

/**
 * Neutralizes spreadsheet formula prefixes when exporting plain text / CSV rows.
 */
export function neutralizeFormulaInjection(value: string): string {
  const cleaned = stripUnsafeChars(value, MAX_NOTE_LENGTH);
  if (/^[=+\-@\t\r]/.test(cleaned)) {
    return `'${cleaned}`;
  }
  return cleaned;
}

/**
 * Strictly validates an untrusted settings object against allowlists and bounds.
 */
export function sanitizeExportSettings(
  parsed: unknown,
  defaults: ExportSettings
): ExportSettings {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ...defaults };
  }
  const obj = parsed as Record<string, unknown>;

  const numInRange = (val: unknown, min: number, max: number, fallback: number) =>
    typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max ? val : fallback;

  const oneOf = <T extends string>(val: unknown, allowed: readonly T[], fallback: T): T =>
    typeof val === 'string' && (allowed as readonly string[]).includes(val) ? (val as T) : fallback;

  const rawTemplate = typeof obj.filenameTemplate === 'string'
    ? stripUnsafeChars(obj.filenameTemplate, MAX_TEMPLATE_LENGTH)
    : defaults.filenameTemplate;

  return {
    defaultDurationSec: numInRange(obj.defaultDurationSec, 5, 14_400, defaults.defaultDurationSec),
    smartMinSec: numInRange(obj.smartMinSec, 5, 3_600, defaults.smartMinSec),
    smartMaxSec: numInRange(obj.smartMaxSec, 10, 7_200, defaults.smartMaxSec),
    overlapSec: numInRange(obj.overlapSec, 0, 30, defaults.overlapSec),
    minTailSec: numInRange(obj.minTailSec, 0, 180, defaults.minTailSec),
    snapToKeyframes: typeof obj.snapToKeyframes === 'boolean' ? obj.snapToKeyframes : defaults.snapToKeyframes,
    boundaryPolicy: oneOf(obj.boundaryPolicy, ALLOWED_BOUNDARY_POLICIES, defaults.boundaryPolicy),
    outputContainer: oneOf(obj.outputContainer, ALLOWED_OUTPUT_CONTAINERS, defaults.outputContainer),
    filenameTemplate: rawTemplate || defaults.filenameTemplate,
    keepAwake: typeof obj.keepAwake === 'boolean' ? obj.keepAwake : defaults.keepAwake,
    lowMemoryMode: typeof obj.lowMemoryMode === 'boolean' ? obj.lowMemoryMode : defaults.lowMemoryMode,
    batchDelayMs: numInRange(obj.batchDelayMs, 0, 5_000, defaults.batchDelayMs),
    splitMode: oneOf(obj.splitMode, ALLOWED_SPLIT_MODES, defaults.splitMode),
    audioOnly: typeof obj.audioOnly === 'boolean' ? obj.audioOnly : defaults.audioOnly,
    theme: oneOf(obj.theme, ALLOWED_THEME_MODES, defaults.theme),
    palette: oneOf(obj.palette, ALLOWED_THEME_PALETTES, defaults.palette),
    saveDestination: oneOf(obj.saveDestination, ALLOWED_SAVE_DESTINATIONS, defaults.saveDestination),
  };
}

/**
 * Validates and normalizes imported/stored segments safely within [0, maxDuration].
 */
export function sanitizeSegments(raw: unknown, maxDuration: number): ClipSegment[] {
  if (!Array.isArray(raw)) return [];
  const safeMax = Number.isFinite(maxDuration) && maxDuration > 0 ? maxDuration : Number.MAX_SAFE_INTEGER;
  const result: ClipSegment[] = [];

  for (let i = 0; i < Math.min(raw.length, MAX_IMPORTED_SEGMENTS); i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const start = typeof rec.start === 'number' && Number.isFinite(rec.start) ? Math.max(0, rec.start) : null;
    const end = typeof rec.end === 'number' && Number.isFinite(rec.end) ? Math.min(safeMax, rec.end) : null;
    if (start == null || end == null || end - start < 0.5) continue;

    const index = result.length + 1;
    const id =
      typeof rec.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(rec.id)
        ? rec.id
        : `seg_${Date.now()}_${index}`;
    const title =
      typeof rec.title === 'string' ? stripUnsafeChars(rec.title, 80) || `Part ${index}` : `Part ${index}`;
    const note = typeof rec.note === 'string' ? stripUnsafeChars(rec.note, MAX_NOTE_LENGTH) : '';
    const selected = typeof rec.selected === 'boolean' ? rec.selected : true;

    result.push({
      id,
      index,
      title,
      start: Number(start.toFixed(3)),
      end: Number(end.toFixed(3)),
      selected,
      status: 'idle',
      progress: 0,
      exportedBytes: null,
      exportedFilename: null,
      actualStart: null,
      actualEnd: null,
      errorMessage: null,
      note,
    });
  }

  return result;
}
