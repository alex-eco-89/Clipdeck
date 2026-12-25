import React, { useMemo, useRef } from 'react';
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
  const rafRef = useRef<number | null>(null);
  const pendingSeekRef = useRef<number | null>(null);

  const safeDur = Math.max(0.01, duration);
  const playheadPct = clamp((currentTime / safeDur) * 100, 0, 100);

  const timeFromClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    return ratio * safeDur;
  };

  const scheduleSeek = (clientX: number) => {
    pendingSeekRef.current = timeFromClientX(clientX);
    if (rafRef.current != null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      if (pendingSeekRef.current != null) {
        onSeek(pendingSeekRef.current);
      }
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    onSeek(timeFromClientX(e.clientX));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    scheduleSeek(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    if (rafRef.current != null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  // Thin out keyframe markers visually so long videos stay crisp
  const visibleKeyframes = useMemo(() => {
    const maxVisibleKf = 90;
    const kfStep = Math.max(1, Math.ceil(keyframes.length / maxVisibleKf));
    return keyframes.filter((_, i) => i % kfStep === 0);
  }, [keyframes]);

  const barHeights = useMemo(
    () => waveformPeaks.map((amp) => Math.max(10, Math.round(amp * 92))),
    [waveformPeaks]
  );

  const visualSegmentSlices = useMemo(() => {
    const sorted = [...segments].sort((a, b) => a.start - b.start || a.end - b.end);
    return sorted.map((seg, i) => {
      let visStart = seg.start;
      let visEnd = seg.end;
      const prev = sorted[i - 1];
      const next = sorted[i + 1];
      if (prev && prev.end > visStart) {
        visStart = (prev.end + seg.start) / 2;
      }
      if (next && next.start < visEnd) {
        visEnd = (seg.end + next.start) / 2;
      }
      if (visEnd <= visStart) {
        visEnd = visStart + safeDur * 0.02;
      }
      const left = clamp((visStart / safeDur) * 100, 0, 99);
      const width = clamp(((visEnd - visStart) / safeDur) * 100, 1.5, 100 - left);
      return { seg, left, width };
    });
  }, [segments, safeDur]);

  return (
    <div className="glass-panel rounded-[28px] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 mb-3.5">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-[#98A1B0]">
          <span className="font-semibold text-slate-900 dark:text-[#F1F3F5]">Timeline</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num">{segments.length} clip{segments.length === 1 ? '' : 's'}</span>
          {keyframes.length > 0 && (
            <span className="hidden sm:inline-flex items-center gap-2">
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{keyframes.length} keyframes</span>
            </span>
          )}
          {!isRealAudioWaveform && (
            <span className="hidden sm:inline-flex items-center gap-2">
              <span aria-hidden="true">·</span>
              <span>Low-memory preview</span>
            </span>
          )}
        </div>
        <span className="glass-track px-3 py-1 rounded-full font-mono-num text-xs font-semibold text-slate-900 dark:text-[#F1F3F5] whitespace-nowrap">
          {formatTimecode(currentTime, { showMillis: true })} / {formatTimecode(duration)}
        </span>
      </div>

      {/* Segment bands pill strip (non-overlapping visual slices so every clip pill stays visible) */}
      {visualSegmentSlices.length > 0 && (
        <div className="relative h-8 w-full mb-2 flex items-center" aria-label="Segment map">
          {visualSegmentSlices.map(({ seg, left, width }, idx) => {
            const isActive = seg.id === activeSegmentId;
            const isSaved = seg.status === 'saved';
            return (
              <button
                key={seg.id}
                type="button"
                onClick={() => onSelectSegment(seg)}
                title={`${seg.title}: ${formatTimecode(seg.start)} – ${formatTimecode(seg.end)}`}
                aria-label={`Jump to ${seg.title}, ${formatTimecode(seg.start)} to ${formatTimecode(seg.end)}`}
                style={{ left: `calc(${left}% + 1px)`, width: `calc(${width}% - 2px)` }}
                className={`press-smooth absolute top-0 bottom-0 rounded-full border text-[11px] font-mono-num font-semibold px-2 truncate text-left cursor-pointer ${
                  isActive
                    ? 'glass-accent-pill border-white/30 text-white z-10'
                    : isSaved
                      ? 'bg-[#1F8A5B]/20 border-[#1F8A5B]/45 text-[#176844] dark:text-[#6EE7B7] backdrop-blur-md'
                      : idx % 2 === 0
                        ? 'bg-white/60 dark:bg-white/[0.08] border-white/70 dark:border-white/[0.12] text-slate-700 dark:text-[#CBD2DC] hover:bg-white/85 dark:hover:bg-white/[0.14]'
                        : 'bg-slate-200/60 dark:bg-white/[0.05] border-white/60 dark:border-white/[0.1] text-slate-700 dark:text-[#CBD2DC] hover:bg-white/80 dark:hover:bg-white/[0.12]'
                }`}
              >
                {seg.index}
              </button>
            );
          })}
        </div>
      )}

      {/* Interactive GPU-composited waveform & scrub rail */}
      <div className="relative">
        <div
          ref={trackRef}
          data-testid="waveform-timeline"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="glass-track relative h-20 sm:h-24 w-full rounded-[22px] overflow-hidden select-none touch-none cursor-ew-resize"
        >
          {/* Active segment overlay shade */}
          {activeSegmentId && (() => {
            const active = segments.find((s) => s.id === activeSegmentId);
            if (!active) return null;
            const left = clamp((active.start / safeDur) * 100, 0, 100);
            const width = clamp(((active.end - active.start) / safeDur) * 100, 0, 100 - left);
            return (
              <div
                className="bg-accent-soft absolute inset-y-0 pointer-events-none transition-[left,width] duration-200 ease-out"
                style={{ left: `${left}%`, width: `${width}%` }}
              />
            );
          })()}

          {/* Responsive SVG waveform (never collapses on narrow mobile screens) */}
          <svg
            viewBox={`0 0 ${Math.max(1, barHeights.length * 4)} 100`}
            preserveAspectRatio="none"
            aria-hidden="true"
            className="absolute inset-x-2 inset-y-2.5 w-[calc(100%-16px)] h-[calc(100%-20px)] pointer-events-none"
          >
            {barHeights.map((heightPct, i) => {
              const h = Math.max(10, heightPct);
              const y = (100 - h) / 2;
              return (
                <rect
                  key={i}
                  x={i * 4 + 0.6}
                  y={y}
                  width={2.4}
                  height={h}
                  rx={1.2}
                  className="fill-slate-500/35 dark:fill-white/[0.22]"
                />
              );
            })}
          </svg>

          {/* GPU-clipped played waveform layer */}
          <svg
            viewBox={`0 0 ${Math.max(1, barHeights.length * 4)} 100`}
            preserveAspectRatio="none"
            aria-hidden="true"
            className="absolute inset-x-2 inset-y-2.5 w-[calc(100%-16px)] h-[calc(100%-20px)] pointer-events-none will-change-[clip-path]"
            style={{ clipPath: `inset(0 ${100 - playheadPct}% 0 0)` }}
          >
            <defs>
              <linearGradient id="clipdeck-wave-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" style={{ stopColor: 'var(--accent-top)' }} />
                <stop offset="100%" style={{ stopColor: 'var(--accent-bot)' }} />
              </linearGradient>
            </defs>
            {barHeights.map((heightPct, i) => {
              const h = Math.max(10, heightPct);
              const y = (100 - h) / 2;
              return (
                <rect
                  key={i}
                  x={i * 4 + 0.6}
                  y={y}
                  width={2.4}
                  height={h}
                  rx={1.2}
                  fill="url(#clipdeck-wave-grad)"
                />
              );
            })}
          </svg>

          {/* Segment cut lines */}
          {segments.slice(1).map((seg) => {
            const left = clamp((seg.start / safeDur) * 100, 0, 100);
            return (
              <div
                key={`cut-${seg.id}`}
                style={{ left: `${left}%` }}
                className="absolute inset-y-0 w-[1px] bg-slate-600/40 dark:bg-white/25 pointer-events-none"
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
                className="absolute bottom-0 h-1.5 w-[1.5px] rounded-t-full bg-slate-500/45 dark:bg-white/30 pointer-events-none"
              />
            );
          })}
        </div>

        {/* GPU-transformed playhead rendered outside rounded corner clip mask */}
        <div className="pointer-events-none absolute inset-y-0 inset-x-2 z-20 overflow-visible">
          <div
            style={{ transform: `translate3d(${playheadPct}%, 0, 0)` }}
            className="absolute inset-0 will-change-transform"
          >
            <div
              className="relative h-full w-[2px] -ml-[1px] rounded-full"
              style={{
                background: 'var(--accent)',
                boxShadow: '0 0 10px var(--accent-glow)',
              }}
            >
              <div
                className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 border-white"
                style={{
                  background: 'linear-gradient(180deg, var(--accent-top) 0%, var(--accent-bot) 100%)',
                  boxShadow: '0 2px 8px var(--accent-glow)',
                }}
              />
            </div>
          </div>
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
      <div className="mt-2.5 flex items-center justify-between font-mono-num text-[11px] text-slate-500 dark:text-[#8690A0] px-1">
        {ticks.map((t) => (
          <span key={t}>{formatTimecode(duration * t)}</span>
        ))}
      </div>
    </div>
  );
};
