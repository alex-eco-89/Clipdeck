import type { ClipSegment, ExportSettings, ProjectDraft } from '../types';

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
};

export function loadExportSettings(): ExportSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_EXPORT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ExportSettings>;
    return {
      ...DEFAULT_EXPORT_SETTINGS,
      ...parsed,
      defaultDurationSec:
        typeof parsed.defaultDurationSec === 'number' && parsed.defaultDurationSec >= 5
          ? parsed.defaultDurationSec
          : DEFAULT_EXPORT_SETTINGS.defaultDurationSec,
      smartMinSec:
        typeof parsed.smartMinSec === 'number' && parsed.smartMinSec >= 5
          ? parsed.smartMinSec
          : DEFAULT_EXPORT_SETTINGS.smartMinSec,
      smartMaxSec:
        typeof parsed.smartMaxSec === 'number' && parsed.smartMaxSec >= 10
          ? parsed.smartMaxSec
          : DEFAULT_EXPORT_SETTINGS.smartMaxSec,
      overlapSec:
        typeof parsed.overlapSec === 'number' && parsed.overlapSec >= 0 && parsed.overlapSec <= 30
          ? parsed.overlapSec
          : DEFAULT_EXPORT_SETTINGS.overlapSec,
      minTailSec:
        typeof parsed.minTailSec === 'number' && parsed.minTailSec >= 0 && parsed.minTailSec <= 180
          ? parsed.minTailSec
          : DEFAULT_EXPORT_SETTINGS.minTailSec,
      batchDelayMs:
        typeof parsed.batchDelayMs === 'number' && parsed.batchDelayMs >= 0 && parsed.batchDelayMs <= 5000
          ? parsed.batchDelayMs
          : DEFAULT_EXPORT_SETTINGS.batchDelayMs,
    };
  } catch {
    return { ...DEFAULT_EXPORT_SETTINGS };
  }
}

export function saveExportSettings(settings: ExportSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAllDrafts(): ProjectDraft[] {
  try {
    const raw = localStorage.getItem(DRAFTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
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
      fingerprint: params.fingerprint,
      fileName: params.fileName,
      fileSize: params.fileSize,
      duration: params.duration,
      updatedAt: Date.now(),
      segments: params.segments.map((s) => ({
        id: s.id,
        index: s.index,
        title: s.title,
        start: s.start,
        end: s.end,
        selected: s.selected,
        note: s.note,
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
