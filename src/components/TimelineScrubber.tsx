import React, { useRef } from 'react';
import type { ClipSegment } from '../types';
import { clamp, formatTimecode } from '../utils/timecode';

interface TimelineScrubberProps {
  duration: number;
  currentTime: number;
  segments: ClipSegment[];
  activeSegmentId: string | null;
  waveformPeaks: number[];
  isRealAudioWaveform: boolean;
  keyframes: number[];
  onSeek: (time: number) => void;
  onSelectSegment: (segment: ClipSegment) => void;
}

export const TimelineScrubber: React.FC<TimelineScrubberProps> = ({
  duration,
  currentTime,
  segments,
  activeSegmentId,
  waveformPeaks,
  isRealAudioWaveform,
  keyframes,
  onSeek,
  onSelectSegment,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const safeDur = Math.max(0.01, duration);
  const playheadPct = clamp((currentTime / safeDur) * 100, 0, 100);

  const timeFromClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    return ratio * safeDur;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    onSeek(timeFromClientX(e.clientX));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    onSeek(timeFromClientX(e.clientX));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  // Thin out keyframe markers visually so long videos stay crisp
  const maxVisibleKf = 90;
  const kfStep = Math.max(1, Math.ceil(keyframes.length / maxVisibleKf));
  const visibleKeyframes = keyframes.filter((_, i) => i % kfStep === 0);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-[#252A33] bg-white dark:bg-[#13161B] p-4">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-[#949BA6]">
          <span className="font-medium text-slate-900 dark:text-[#E7E9ED]">Timeline</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num">{segments.length} clip{segments.length === 1 ? '' : 's'}</span>
          {keyframes.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num hidden sm:inline">{keyframes.length} keyframes indexed</span>
            </>
          )}
          {!isRealAudioWaveform && (
            <>
              <span aria-hidden="true">·</span>
              <span className="hidden sm:inline">Low-memory preview</span>
            </>
          )}
        </div>
        <span className="font-mono-num text-xs font-medium text-slate-900 dark:text-[#F1F3F5]">
          {formatTimecode(currentTime, { showMillis: true })} / {formatTimecode(duration)}
        </span>
      </div>

      {/* Segment bands strip */}
      {segments.length > 0 && (
        <div className="relative h-7 w-full mb-1.5" aria-label="Segment map">
          {segments.map((seg, idx) => {
            const left = clamp((seg.start / safeDur) * 100, 0, 100);
            const width = clamp(((seg.end - seg.start) / safeDur) * 100, 0.8, 100 - left);
            const isActive = seg.id === activeSegmentId;
            const isSaved = seg.status === 'saved';
            return (
              <button
                key={seg.id}
                type="button"
                onClick={() => onSelectSegment(seg)}
                title={`${seg.title}: ${formatTimecode(seg.start)} – ${formatTimecode(seg.end)}`}
                aria-label={`Jump to ${seg.title}, ${formatTimecode(seg.start)} to ${formatTimecode(seg.end)}`}
                style={{ left: `${left}%`, width: `${width}%` }}
                className={`absolute top-0 bottom-0 rounded-md border text-[11px] font-mono-num font-medium px-1.5 truncate text-left transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#E5482E] border-[#E5482E] text-white z-10'
                    : isSaved
                      ? 'bg-[#1F8A5B]/18 border-[#1F8A5B]/50 text-[#176844] dark:text-[#6EE7B7]'
                      : idx % 2 === 0
                        ? 'bg-slate-100 dark:bg-[#1D222B] border-slate-300 dark:border-[#303744] text-slate-700 dark:text-[#CBD2DC] hover:border-slate-400 dark:hover:border-[#495366]'
                        : 'bg-slate-200/75 dark:bg-[#232934] border-slate-300 dark:border-[#303744] text-slate-700 dark:text-[#CBD2DC] hover:border-slate-400 dark:hover:border-[#495366]'
                }`}
              >
                {seg.index}
              </button>
            );
          })}
        </div>
      )}

      {/* Interactive waveform & scrub rail */}
      <div
        ref={trackRef}
        data-testid="waveform-timeline"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="relative h-20 sm:h-24 w-full rounded-xl bg-slate-100 dark:bg-[#0E1115] border border-slate-200 dark:border-[#222730] overflow-hidden select-none touch-none cursor-ew-resize"
      >
        {/* Active segment overlay shade */}
        {activeSegmentId && (() => {
          const active = segments.find((s) => s.id === activeSegmentId);
          if (!active) return null;
          const left = clamp((active.start / safeDur) * 100, 0, 100);
          const width = clamp(((active.end - active.start) / safeDur) * 100, 0, 100 - left);
          return (
            <div
              className="absolute inset-y-0 bg-[#E5482E]/12 pointer-events-none"
              style={{ left: `${left}%`, width: `${width}%` }}
            />
          );
        })()}

        {/* Waveform bars */}
        <div className="absolute inset-x-1 inset-y-2 flex items-center gap-[2px] pointer-events-none">
          {waveformPeaks.map((amp, i) => {
            const pct = (i / Math.max(1, waveformPeaks.length - 1)) * 100;
            const past = pct <= playheadPct;
            const heightPct = Math.max(8, Math.round(amp * 94));
            return (
              <div
                key={i}
                style={{ height: `${heightPct}%` }}
                className={`flex-1 rounded-[1px] transition-colors duration-75 ${
                  past ? 'bg-[#E5482E]/85' : 'bg-slate-400/55 dark:bg-[#414957]'
                }`}
              />
            );
          })}
        </div>

        {/* Segment cut lines */}
        {segments.slice(1).map((seg) => {
          const left = clamp((seg.start / safeDur) * 100, 0, 100);
          return (
            <div
              key={`cut-${seg.id}`}
              style={{ left: `${left}%` }}
              className="absolute inset-y-0 w-[1px] bg-slate-500/50 dark:bg-white/25 pointer-events-none"
            />
          );
        })}

        {/* Keyframe ticks along bottom rail */}
        {visibleKeyframes.map((kf, i) => {
          const left = clamp((kf / safeDur) * 100, 0, 100);
          return (
            <div
              key={`kf-${i}`}
              style={{ left: `${left}%` }}
              className="absolute bottom-0 h-1.5 w-[1px] bg-slate-500/45 dark:bg-white/30 pointer-events-none"
            />
          );
        })}

        {/* Playhead */}
        <div
          style={{ left: `${playheadPct}%` }}
          className="absolute inset-y-0 -ml-[1px] w-[2px] bg-[#E5482E] pointer-events-none z-20"
        >
          <div className="w-3 h-3 -ml-[5px] -mt-[1px] rounded-b-sm bg-[#E5482E]" />
        </div>
      </div>

      {/* Accessible range scrubber fallback for keyboard users */}
      <input
        type="range"
        min={0}
        max={safeDur}
        step={0.1}
        value={clamp(currentTime, 0, safeDur)}
        onChange={(e) => onSeek(Number(e.target.value))}
        aria-label="Seek timeline position"
        className="studio-range w-full mt-2 sr-only focus:not-sr-only focus:block"
      />

      {/* Ruler labels */}
      <div className="mt-2 flex items-center justify-between font-mono-num text-[11px] text-slate-500 dark:text-[#7E8694]">
        {ticks.map((t) => (
          <span key={t}>{formatTimecode(duration * t)}</span>
        ))}
      </div>
    </div>
  );
};
