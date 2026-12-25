/**
 * Export utilities for YouTube/podcast chapters, validated JSON project plans,
 * safe clipboard writes, and native mobile Web Share API integration.
 */
import type { ClipSegment, MediaMetadata, ThemePalette } from '../types';
import {
  MAX_JSON_IMPORT_BYTES,
  neutralizeFormulaInjection,
  safeJsonParse,
  sanitizeSegments,
  stripUnsafeChars,
} from './security';
import { formatDurationCompact, formatTimecode, sanitizeFilename } from './timecode';

export interface PalettePreset {
  id: ThemePalette;
  name: string;
  styleTag: string;
  swatch: string;
  swatchSecondary: string;
}

export const THEME_PALETTES: readonly PalettePreset[] = [
  {
    id: 'studio',
    name: 'Studio',
    styleTag: 'Vermilion',
    swatch: '#E5482E',
    swatchSecondary: '#FF7B61',
  },
  {
    id: 'ios',
    name: 'iOS',
    styleTag: 'Liquid Blue',
    swatch: '#0A84FF',
    swatchSecondary: '#5AC8FA',
  },
  {
    id: 'oneui',
    name: 'One UI',
    styleTag: 'Horizon Blue',
    swatch: '#2563EB',
    swatchSecondary: '#60A5FA',
  },
  {
    id: 'coloros',
    name: 'ColorOS',
    styleTag: 'Aqua Mint',
    swatch: '#00A884',
    swatchSecondary: '#34D399',
  },
  {
    id: 'amber',
    name: 'Amber',
    styleTag: 'Warm Gold',
    swatch: '#D97706',
    swatchSecondary: '#FBBF24',
  },
  {
    id: 'rose',
    name: 'Rose',
    styleTag: 'Coral Pink',
    swatch: '#E11D48',
    swatchSecondary: '#FB7185',
  },
];

/**
 * Generates YouTube / Spotify / podcast-compatible timestamp chapter markers.
 */
export function buildChaptersText(segments: ClipSegment[], duration: number): string {
  const alwaysHours = duration >= 3600;
  const sorted = [...segments].sort((a, b) => a.start - b.start);
  return sorted
    .map((seg) => {
      const ts = formatTimecode(seg.start, { alwaysHours });
      const title = neutralizeFormulaInjection(seg.title || `Part ${seg.index}`);
      const note = seg.note ? ` — ${neutralizeFormulaInjection(seg.note)}` : '';
      return `${ts} ${title}${note}`;
    })
    .join('\n');
}

/**
 * Generates a CSV cue sheet with formula-injection protection.
 */
export function buildCsvCueSheet(segments: ClipSegment[]): string {
  const esc = (val: string) => `"${neutralizeFormulaInjection(val).replace(/"/g, '""')}"`;
  const header = 'Index,Title,Start,End,Duration,Note';
  const rows = [...segments]
    .sort((a, b) => a.start - b.start)
    .map((seg) =>
      [
        String(seg.index),
        esc(seg.title || `Part ${seg.index}`),
        formatTimecode(seg.start, { showMillis: true }),
        formatTimecode(seg.end, { showMillis: true }),
        formatDurationCompact(seg.end - seg.start),
        esc(seg.note || ''),
      ].join(',')
    );
  return [header, ...rows].join('\n');
}

/**
 * Generates a portable JSON project plan without sensitive device paths.
 */
export function buildProjectPlanJson(metadata: MediaMetadata, segments: ClipSegment[]): string {
  const payload = {
    app: 'ClipDeck',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    source: {
      baseName: stripUnsafeChars(metadata.baseName, 120),
      duration: metadata.duration,
      format: metadata.formatName,
    },
    segments: [...segments]
      .sort((a, b) => a.start - b.start)
      .map((s) => ({
        id: s.id,
        index: s.index,
        title: stripUnsafeChars(s.title, 80),
        start: Number(s.start.toFixed(3)),
        end: Number(s.end.toFixed(3)),
        selected: s.selected,
        note: stripUnsafeChars(s.note, 400),
      })),
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Parses and strictly validates an imported JSON project plan.
 */
export async function parseImportedProjectPlan(
  file: File,
  maxDuration: number
): Promise<{ segments: ClipSegment[]; warning: string | null }> {
  if (file.size <= 0) {
    throw new Error('Selected plan file is empty.');
  }
  if (file.size > MAX_JSON_IMPORT_BYTES) {
    throw new Error('Project plan exceeds 1 MB safety limit.');
  }
  const text = await file.text();
  const parsed = safeJsonParse<unknown>(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid JSON project plan format.');
  }
  const rec = parsed as Record<string, unknown>;
  const segments = sanitizeSegments(rec.segments, maxDuration);
  if (segments.length === 0) {
    throw new Error('No valid clips found inside that project plan.');
  }
  const srcObj = rec.source && typeof rec.source === 'object' ? (rec.source as Record<string, unknown>) : null;
  const importedDur = srcObj && typeof srcObj.duration === 'number' ? srcObj.duration : null;
  const warning =
    importedDur != null && Math.abs(importedDur - maxDuration) > 2
      ? 'Plan duration differs from current media — bounds were clamped safely.'
      : null;
  return { segments, warning };
}

export function buildSafeExportName(baseName: string, suffix: string, ext: string): string {
  const safeBase = sanitizeFilename(baseName || 'clipdeck');
  const safeSuffix = sanitizeFilename(suffix);
  const safeExt = ext.startsWith('.') ? ext : `.${ext}`;
  return `${safeBase}_${safeSuffix}${safeExt}`;
}

export async function copyTextSafely(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

export function canShareFile(blob: Blob, filename: string, mimeType: string): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function' || typeof File === 'undefined') {
    return false;
  }
  try {
    const file = new File([blob], filename, { type: mimeType || blob.type || 'application/octet-stream' });
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export async function shareExportedFile(
  blob: Blob,
  filename: string,
  mimeType: string
): Promise<boolean> {
  if (!canShareFile(blob, filename, mimeType)) return false;
  try {
    const file = new File([blob], filename, { type: mimeType || blob.type || 'application/octet-stream' });
    await navigator.share({ files: [file], title: filename });
    return true;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') return false;
    return false;
  }
}
