/**
 * Pure formatting and parsing utilities for timecodes, sizes, FPS, and filenames.
 */

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (min > max) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Formats seconds as HH:MM:SS (or MM:SS if under an hour and alwaysHours is false).
 */
export function formatTimecode(
  seconds: number,
  options: { showMillis?: boolean; alwaysHours?: boolean } = {}
): string {
  const { showMillis = false, alwaysHours = false } = options;
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalMs = Math.round(safe * 1000);
  const hours = Math.floor(totalMs / 3_600_000);
  const minutes = Math.floor((totalMs % 3_600_000) / 60_000);
  const secs = Math.floor((totalMs % 60_000) / 1000);
  const centis = Math.floor((totalMs % 1000) / 10);

  const mm = String(minutes).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  const base = hours > 0 || alwaysHours ? `${String(hours).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`;

  if (showMillis) {
    return `${base}.${String(centis).padStart(2, '0')}`;
  }
  return base;
}

/**
 * Filename-safe timecode (e.g. 04m12s or 1h05m20s).
 */
export function formatFilenameTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}h${String(m).padStart(2, '0')}m${String(s).padStart(2, '0')}s`;
  }
  return `${String(m).padStart(2, '0')}m${String(s).padStart(2, '0')}s`;
}

/**
 * Compact duration label (e.g. "4m 15s", "1h 12m", "45s").
 */
export function formatDurationCompact(seconds: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  if (m > 0) {
    return s > 0 ? `${m}m ${s}s` : `${m}m`;
  }
  return `${s}s`;
}

/**
 * Parses user-entered time strings: "HH:MM:SS", "MM:SS", "MM:SS.ms", or raw seconds "185".
 * Returns null when input is invalid or empty.
 */
export function parseTimecode(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  if (/^\d+(\.\d+)?$/.test(cleaned)) {
    const val = Number(cleaned);
    return Number.isFinite(val) && val >= 0 ? val : null;
  }

  const parts = cleaned.split(':');
  if (parts.length < 2 || parts.length > 3) return null;

  const numbers = parts.map((p) => (/^\d+(\.\d+)?$/.test(p.trim()) ? Number(p.trim()) : NaN));
  if (numbers.some((n) => !Number.isFinite(n) || n < 0)) return null;

  if (numbers.length === 2) {
    const [m, s] = numbers;
    if (s >= 60) return null;
    return m * 60 + s;
  }

  const [h, m, s] = numbers;
  if (m >= 60 || s >= 60) return null;
  return h * 3600 + m * 60 + s;
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx++;
  }
  const decimals = value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(decimals)} ${units[unitIdx]}`;
}

export function formatFps(fps: number | null | undefined): string {
  if (fps == null || !Number.isFinite(fps) || fps <= 0) return '—';
  // Snap to the closest common broadcast frame rate when within 0.05 fps
  const common = [23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60, 120];
  let best: number | null = null;
  let bestDiff = 0.05;
  for (const c of common) {
    const diff = Math.abs(fps - c);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = c;
    }
  }
  const value = best ?? fps;
  return Number.isInteger(value) ? `${value} fps` : `${value.toFixed(2)} fps`;
}

export function formatBitrate(bps: number | null | undefined): string {
  if (bps == null || !Number.isFinite(bps) || bps <= 0) return '—';
  if (bps >= 1_000_000) return `${(bps / 1_000_000).toFixed(1)} Mbps`;
  return `${Math.round(bps / 1000)} kbps`;
}

export function stripExtension(fileName: string): string {
  const trimmed = fileName.trim();
  const dot = trimmed.lastIndexOf('.');
  if (dot <= 0) return trimmed || 'recording';
  return trimmed.slice(0, dot);
}

export function getExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot <= 0 || dot === fileName.length - 1) return '';
  return fileName.slice(dot).toLowerCase();
}

const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

export function sanitizeFilename(name: string): string {
  const cleaned = name
    .replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[<>:"/\\|?*]/g, '')
    .replace(/\.\.+/g, '.')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_.-]+|[_.-]+$/g, '')
    .slice(0, 120) || 'clip';
  return WINDOWS_RESERVED_NAMES.test(cleaned) ? `clip_${cleaned}` : cleaned;
}

export function buildSegmentFilename(
  template: string,
  params: {
    baseName: string;
    index: number;
    totalCount: number;
    title: string;
    start: number;
    end: number;
    extension: string;
  }
): string {
  const padLen = Math.max(2, String(params.totalCount).length);
  const partNum = String(params.index).padStart(padLen, '0');
  const rawExt = (params.extension || '.mp4').toLowerCase().replace(/[^a-z0-9.]/g, '');
  const ext = rawExt.startsWith('.') ? rawExt : `.${rawExt || 'mp4'}`;

  const raw = (template || '{title}_part{part}')
    .replace(/\{title\}/g, params.baseName)
    .replace(/\{clip\}/g, params.title)
    .replace(/\{part\}/g, partNum)
    .replace(/\{n\}/g, String(params.index))
    .replace(/\{start\}/g, formatFilenameTime(params.start))
    .replace(/\{end\}/g, formatFilenameTime(params.end))
    .replace(/\{dur\}/g, formatFilenameTime(params.end - params.start));

  return `${sanitizeFilename(raw)}${ext}`;
}

/**
 * Ensures unique filenames within a batch export so browsers never overwrite duplicates.
 */
export function ensureUniqueFilename(candidate: string, used: Set<string>): string {
  const lower = candidate.toLowerCase();
  if (!used.has(lower)) {
    used.add(lower);
    return candidate;
  }
  const dot = candidate.lastIndexOf('.');
  const stem = dot > 0 ? candidate.slice(0, dot) : candidate;
  const ext = dot > 0 ? candidate.slice(dot) : '';
  let counter = 2;
  while (used.has(`${stem}_${counter}${ext}`.toLowerCase())) {
    counter++;
  }
  const unique = `${stem}_${counter}${ext}`;
  used.add(unique.toLowerCase());
  return unique;
}
