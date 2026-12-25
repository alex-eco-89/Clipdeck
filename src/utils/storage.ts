import type { ClipSegment, ExportSettings, ProjectDraft } from '../types';
import {
  safeJsonParse,
  sanitizeExportSettings,
  sanitizeSegments,
  stripUnsafeChars,
} from './security';

const SETTINGS_KEY = 'clipdeck:settings:v1';
const DRAFTS_KEY = 'clipdeck:drafts:v1';
const MAX_DRAFTS = 12;

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  defaultDurationSec: 240, // 4 minutes (right in the 3–5 min sweet spot!)
  smartMinSec: 180,        // 3 minutes
  smartMaxSec: 300,        // 5 minutes
  overlapSec: 0,
  minTailSec: 45,
  snapToKeyframes: true,
  boundaryPolicy: 'expand',
  outputContainer: 'original',
  filenameTemplate: '{title}_part{part}',
  keepAwake: true,
  lowMemoryMode: true,     // Safer default on mobile Chrome & low-RAM devices
  batchDelayMs: 650,       // Prevents mobile browser from blocking rapid multi-file downloads
  splitMode: 'fixed',
  audioOnly: false,
  theme: 'dark',
  palette: 'studio',
  saveDestination: 'gallery',
};

export function loadExportSettings(): ExportSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_EXPORT_SETTINGS };
    const parsed = safeJsonParse<unknown>(raw);
    return sanitizeExportSettings(parsed, DEFAULT_EXPORT_SETTINGS);
  } catch {
    return { ...DEFAULT_EXPORT_SETTINGS };
  }
}

export function saveExportSettings(settings: ExportSettings): void {
  try {
    const safe = sanitizeExportSettings(settings, DEFAULT_EXPORT_SETTINGS);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(safe));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAllDrafts(): ProjectDraft[] {
  try {
    const raw = localStorage.getItem(DRAFTS_KEY);
    if (!raw) return [];
    const parsed = safeJsonParse<unknown>(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: ProjectDraft[] = [];
    for (const item of parsed.slice(0, MAX_DRAFTS)) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const d = item as Record<string, unknown>;
      if (
        typeof d.fingerprint !== 'string' ||
        typeof d.fileName !== 'string' ||
        typeof d.fileSize !== 'number' ||
        typeof d.duration !== 'number' ||
        !Number.isFinite(d.duration) ||
        d.duration <= 0
      ) {
        continue;
      }
      const cleanSegs = sanitizeSegments(d.segments, d.duration);
      valid.push({
        fingerprint: stripUnsafeChars(d.fingerprint, 180),
        fileName: stripUnsafeChars(d.fileName, 180),
        fileSize: Math.max(0, d.fileSize),
        duration: d.duration,
        updatedAt: typeof d.updatedAt === 'number' && Number.isFinite(d.updatedAt) ? d.updatedAt : Date.now(),
        segments: cleanSegs.map((s) => ({
          id: s.id,
          index: s.index,
          title: s.title,
          start: s.start,
          end: s.end,
          selected: s.selected,
          note: s.note,
        })),
      });
    }
    return valid;
  } catch {
    return [];
  }
}

export function loadDraftByFingerprint(fingerprint: string): ProjectDraft | null {
  const drafts = loadAllDrafts();
  return drafts.find((d) => d.fingerprint === fingerprint) ?? null;
}

export function saveProjectDraft(params: {
  fingerprint: string;
  fileName: string;
  fileSize: number;
  duration: number;
  segments: ClipSegment[];
}): void {
  try {
    const drafts = loadAllDrafts().filter((d) => d.fingerprint !== params.fingerprint);
    const entry: ProjectDraft = {
      fingerprint: stripUnsafeChars(params.fingerprint, 180),
      fileName: stripUnsafeChars(params.fileName, 180),
      fileSize: Math.max(0, params.fileSize),
      duration: params.duration,
      updatedAt: Date.now(),
      segments: params.segments.slice(0, 500).map((s) => ({
        id: s.id,
        index: s.index,
        title: stripUnsafeChars(s.title, 80) || `Part ${s.index}`,
        start: s.start,
        end: s.end,
        selected: Boolean(s.selected),
        note: stripUnsafeChars(s.note, 400),
      })),
    };
    const next = [entry, ...drafts].slice(0, MAX_DRAFTS);
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
}

export function clearDraft(fingerprint: string): void {
  try {
    const next = loadAllDrafts().filter((d) => d.fingerprint !== fingerprint);
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
}

export function getDraftCount(): number {
  return loadAllDrafts().length;
}

export function clearAllLocalData(): void {
  try {
    localStorage.removeItem(SETTINGS_KEY);
    localStorage.removeItem(DRAFTS_KEY);
  } catch {
    // Ignore
  }
}

