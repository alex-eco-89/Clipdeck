import type { AutoSplitOptions, BoundaryPolicy, ClipSegment, SmartSplitOptions } from '../types';
import { clamp } from './timecode';

const MIN_SEGMENT_DURATION = 0.5;

let idCounter = 1;
export function createSegmentId(prefix = 'seg'): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter.toString(36)}`;
}

/**
 * Finds the nearest keyframe to `target` respecting the chosen boundary policy:
 * - 'expand': for a start point pick <= target; for an end point pick >= target
 * - 'shrink': for a start point pick >= target; for an end point pick <= target
 */
export function snapTimeToKeyframe(
  target: number,
  keyframes: number[],
  edge: 'start' | 'end',
  policy: BoundaryPolicy = 'expand',
  totalDuration = Infinity
): number {
  if (!keyframes || keyframes.length === 0) {
    return clamp(target, 0, totalDuration);
  }

  // Prefer keyframes <= target when expanding start or shrinking end
  const preferBefore =
    (edge === 'start' && policy === 'expand') || (edge === 'end' && policy === 'shrink');

  let lo = 0;
  let hi = keyframes.length - 1;
  let beforeIdx = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (keyframes[mid] <= target + 0.001) {
      beforeIdx = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  if (preferBefore) {
    const chosen = beforeIdx >= 0 ? keyframes[beforeIdx] : keyframes[0];
    return clamp(chosen, 0, totalDuration);
  }

  const afterIdx = beforeIdx + 1;
  if (afterIdx < keyframes.length) {
    return clamp(keyframes[afterIdx], 0, totalDuration);
  }
  return clamp(totalDuration, 0, totalDuration);
}

export function reindexSegments(segments: ClipSegment[], updateDefaultTitles = false): ClipSegment[] {
  const sorted = [...segments].sort((a, b) => a.start - b.start || a.end - b.end);
  return sorted.map((seg, i) => {
    const nextIndex = i + 1;
    const isGeneric = /^Part \d+$/.test(seg.title.trim());
    return {
      ...seg,
      index: nextIndex,
      title: updateDefaultTitles && isGeneric ? `Part ${nextIndex}` : seg.title,
    };
  });
}

export function createSegment(params: {
  index: number;
  start: number;
  end: number;
  title?: string;
  note?: string;
  selected?: boolean;
}): ClipSegment {
  return {
    id: createSegmentId(),
    index: params.index,
    title: params.title ?? `Part ${params.index}`,
    start: Number(params.start.toFixed(3)),
    end: Number(params.end.toFixed(3)),
    selected: params.selected ?? true,
    status: 'idle',
    progress: 0,
    exportedBytes: null,
    exportedFilename: null,
    actualStart: null,
    actualEnd: null,
    errorMessage: null,
    note: params.note ?? '',
  };
}

/**
 * Splits a media duration into fixed-length segments (e.g., 3 min, 4 min, 5 min).
 * Supports optional context overlap and merging tiny trailing fragments.
 */
export function generateAutoSegments(duration: number, options: AutoSplitOptions): ClipSegment[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];

  const target = Math.max(1, options.targetDurationSec);
  const overlap = Math.max(0, Math.min(options.overlapSec ?? 0, target * 0.4));
  const minTail = Math.max(0, Math.min(options.minTailSec ?? 0, target * 0.6));
  const keyframes = options.keyframes ?? [];
  const policy = options.boundaryPolicy ?? 'expand';
  const titlePrefix = options.titlePrefix ?? 'Part';

  const rawRanges: Array<{ start: number; end: number }> = [];
  let cursor = 0;

  while (cursor < duration - 0.05) {
    const segStart = cursor === 0 ? 0 : Math.max(0, cursor - overlap);
    let segEnd = Math.min(duration, cursor + target);

    // If remaining tail after segEnd would be too short, absorb it into this segment
    const remaining = duration - segEnd;
    if (remaining > 0 && remaining <= minTail) {
      segEnd = duration;
    }

    if (segEnd - segStart >= MIN_SEGMENT_DURATION || rawRanges.length === 0) {
      rawRanges.push({ start: segStart, end: segEnd });
    } else if (rawRanges.length > 0) {
      rawRanges[rawRanges.length - 1].end = duration;
    }

    if (segEnd >= duration - 0.05) break;
    cursor += target;
  }

  // Optionally snap boundaries to keyframes
  const snappedRanges =
    keyframes.length > 0
      ? rawRanges.map((r, i) => {
          const isFirst = i === 0;
          const isLast = i === rawRanges.length - 1;
          const start = isFirst ? 0 : snapTimeToKeyframe(r.start, keyframes, 'start', policy, duration);
          const end = isLast ? duration : snapTimeToKeyframe(r.end, keyframes, 'end', policy, duration);
          if (end - start < MIN_SEGMENT_DURATION) {
            return r;
          }
          return { start, end };
        })
      : rawRanges;

  return snappedRanges.map((r, idx) =>
    createSegment({
      index: idx + 1,
      title: `${titlePrefix} ${idx + 1}`,
      start: r.start,
      end: r.end,
    })
  );
}

/**
 * Finds low-energy pause boundaries inside [minDurationSec, maxDurationSec] windows
 * so podcast clips end naturally between thoughts rather than mid-sentence.
 */
export function generateSmartSegments(duration: number, options: SmartSplitOptions): ClipSegment[] {
  const {
    peaks,
    minDurationSec,
    maxDurationSec,
    targetDurationSec,
    overlapSec = 0,
    keyframes = [],
    boundaryPolicy = 'expand',
    titlePrefix = 'Part',
  } = options;

  if (!Number.isFinite(duration) || duration <= 0) return [];
  if (!peaks || peaks.length < 10) {
    return generateAutoSegments(duration, {
      targetDurationSec,
      overlapSec,
      minTailSec: Math.min(30, minDurationSec * 0.25),
      keyframes,
      boundaryPolicy,
      titlePrefix,
    });
  }

  const safeMin = Math.max(2, Math.min(minDurationSec, maxDurationSec));
  const safeMax = Math.max(safeMin, maxDurationSec);
  const safeTarget = clamp(targetDurationSec, safeMin, safeMax);
  const secPerBin = duration / peaks.length;

  const cutPoints: number[] = [0];
  let cursor = 0;

  while (duration - cursor > safeMax + 0.5) {
    const winStart = cursor + safeMin;
    const winEnd = Math.min(duration - 1, cursor + safeMax);

    const startBin = clamp(Math.floor(winStart / secPerBin), 0, peaks.length - 1);
    const endBin = clamp(Math.ceil(winEnd / secPerBin), startBin, peaks.length - 1);

    // Search for the lowest smoothed energy bin, mildly preferring closeness to safeTarget
    let bestBin = Math.round((cursor + safeTarget) / secPerBin);
    let bestScore = Infinity;
    const windowRadius = Math.max(1, Math.round(0.35 / secPerBin));

    for (let i = startBin; i <= endBin; i++) {
      let sum = 0;
      let count = 0;
      for (let j = Math.max(0, i - windowRadius); j <= Math.min(peaks.length - 1, i + windowRadius); j++) {
        sum += peaks[j];
        count++;
      }
      const avgEnergy = count > 0 ? sum / count : peaks[i];
      const t = i * secPerBin;
      const distPenalty = Math.abs(t - (cursor + safeTarget)) / Math.max(1, safeMax - safeMin) * 0.18;
      const score = avgEnergy + distPenalty;

      if (score < bestScore) {
        bestScore = score;
        bestBin = i;
      }
    }

    const chosenCut = clamp(bestBin * secPerBin, winStart, winEnd);
    cutPoints.push(chosenCut);
    cursor = chosenCut;
  }

  cutPoints.push(duration);

  const segments: ClipSegment[] = [];
  for (let i = 0; i < cutPoints.length - 1; i++) {
    const rawStart = i === 0 ? 0 : Math.max(0, cutPoints[i] - overlapSec);
    const rawEnd = cutPoints[i + 1];
    const start =
      i === 0 || keyframes.length === 0
        ? rawStart
        : snapTimeToKeyframe(rawStart, keyframes, 'start', boundaryPolicy, duration);
    const end =
      i === cutPoints.length - 2 || keyframes.length === 0
        ? rawEnd
        : snapTimeToKeyframe(rawEnd, keyframes, 'end', boundaryPolicy, duration);

    segments.push(
      createSegment({
        index: i + 1,
        title: `${titlePrefix} ${i + 1}`,
        start: start,
        end: end > start + MIN_SEGMENT_DURATION ? end : rawEnd,
      })
    );
  }

  return segments;
}

/**
 * Splits whichever segment contains `time` into two contiguous segments.
 */
export function splitSegmentAtTime(
  segments: ClipSegment[],
  time: number,
  minLength = 1
): ClipSegment[] {
  const idx = segments.findIndex((s) => time > s.start + minLength && time < s.end - minLength);
  if (idx === -1) return segments;

  const target = segments[idx];
  const left: ClipSegment = {
    ...target,
    end: Number(time.toFixed(3)),
    status: 'idle',
    progress: 0,
    exportedBytes: null,
    exportedFilename: null,
    actualStart: null,
    actualEnd: null,
    errorMessage: null,
  };

  const right = createSegment({
    index: target.index + 1,
    title: `${target.title} (b)`,
    start: time,
    end: target.end,
    selected: target.selected,
    note: target.note,
  });

  const next = [...segments];
  next.splice(idx, 1, left, right);
  return reindexSegments(next, true);
}

/**
 * Merges segment at `segmentId` with the segment immediately following it.
 */
export function mergeSegmentWithNext(segments: ClipSegment[], segmentId: string): ClipSegment[] {
  const idx = segments.findIndex((s) => s.id === segmentId);
  if (idx === -1 || idx >= segments.length - 1) return segments;

  const current = segments[idx];
  const following = segments[idx + 1];

  const merged: ClipSegment = {
    ...current,
    start: Math.min(current.start, following.start),
    end: Math.max(current.end, following.end),
    selected: current.selected || following.selected,
    status: 'idle',
    progress: 0,
    exportedBytes: null,
    exportedFilename: null,
    actualStart: null,
    actualEnd: null,
    errorMessage: null,
    note: [current.note, following.note].filter(Boolean).join(' · '),
  };

  const next = [...segments];
  next.splice(idx, 2, merged);
  return reindexSegments(next, true);
}

/**
 * Safely updates a segment's start and end bounds within [0, totalDuration].
 */
export function updateSegmentBounds(
  segments: ClipSegment[],
  segmentId: string,
  newStart: number,
  newEnd: number,
  totalDuration: number
): ClipSegment[] {
  const safeStart = clamp(newStart, 0, Math.max(0, totalDuration - MIN_SEGMENT_DURATION));
  const safeEnd = clamp(newEnd, safeStart + MIN_SEGMENT_DURATION, totalDuration);

  return segments.map((s) => {
    if (s.id !== segmentId) return s;
    const changed = Math.abs(s.start - safeStart) > 0.005 || Math.abs(s.end - safeEnd) > 0.005;
    if (!changed) return s;
    return {
      ...s,
      start: Number(safeStart.toFixed(3)),
      end: Number(safeEnd.toFixed(3)),
      status: 'idle',
      progress: 0,
      exportedBytes: null,
      exportedFilename: null,
      actualStart: null,
      actualEnd: null,
      errorMessage: null,
    };
  });
}

/**
 * Adds a custom segment covering [start, end] and keeps the list ordered.
 */
export function addCustomSegment(
  segments: ClipSegment[],
  start: number,
  end: number,
  totalDuration: number,
  title?: string
): ClipSegment[] {
  const safeStart = clamp(Math.min(start, end), 0, Math.max(0, totalDuration - MIN_SEGMENT_DURATION));
  const safeEnd = clamp(Math.max(start, end), safeStart + MIN_SEGMENT_DURATION, totalDuration);

  const created = createSegment({
    index: segments.length + 1,
    title: title ?? `Part ${segments.length + 1}`,
    start: safeStart,
    end: safeEnd,
  });

  return reindexSegments([...segments, created]);
}

/**
 * Proportional estimate of exported lossless file size based on average source bitrate.
 */
export function estimateSegmentBytes(
  segmentStart: number,
  segmentEnd: number,
  totalDuration: number,
  totalFileSize: number
): number {
  if (totalDuration <= 0 || totalFileSize <= 0) return 0;
  const dur = Math.max(0, segmentEnd - segmentStart);
  return Math.round((dur / totalDuration) * totalFileSize);
}

/**
 * Returns the fingerprint used to match saved segment drafts to the reopened local file.
 */
export function buildProjectFingerprint(fileName: string, fileSize: number, duration: number): string {
  return `${fileName}::${fileSize}::${Math.round(duration)}`;
}
