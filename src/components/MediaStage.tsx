import React from 'react';
import {
  Headphones,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Scissors,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { MediaMetadata } from '../types';
import {
  formatBitrate,
  formatDurationCompact,
  formatFileSize,
  formatFps,
  formatTimecode,
} from '../utils/timecode';

interface MediaStageProps {
  mediaUrl: string;
  metadata: MediaMetadata;
  mediaRef: React.RefObject<HTMLVideoElement | null>;
  isPlaying: boolean;
  isMuted: boolean;
  isLoopingClip: boolean;
  currentTime: number;
  playbackRate: number;
  canSplitAtPlayhead: boolean;
  onTogglePlay: () => void;
  onSeekRelative: (deltaSec: number) => void;
  onToggleMute: () => void;
  onToggleLoop: () => void;
  onCycleSpeed: () => void;
  onSplitAtPlayhead: () => void;
  onSetInPoint: () => void;
  onSetOutPoint: () => void;
  onTimeUpdate: () => void;
  onLoadedMetadata: () => void;
  onPlayStateChange: (playing: boolean) => void;
}

const TRANSPARENT_POSTER =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

export const MediaStage: React.FC<MediaStageProps> = ({
  mediaUrl,
  metadata,
  mediaRef,
  isPlaying,
  isMuted,
  isLoopingClip,
  currentTime,
  playbackRate,
  canSplitAtPlayhead,
  onTogglePlay,
  onSeekRelative,
  onToggleMute,
  onToggleLoop,
  onCycleSpeed,
  onSplitAtPlayhead,
  onSetInPoint,
  onSetOutPoint,
  onTimeUpdate,
  onLoadedMetadata,
  onPlayStateChange,
}) => {
  const [hasFrame, setHasFrame] = React.useState(false);

  React.useEffect(() => {
    setHasFrame(false);
  }, [mediaUrl]);

  const codecSummary = [
    metadata.videoCodec ? metadata.videoCodec.toUpperCase() : null,
    metadata.audioCodec ? metadata.audioCodec.toUpperCase() : null,
  ]
    .filter(Boolean)
    .join(' / ');

  return (
    <div className="glass-panel rounded-[28px] overflow-hidden">
      {/* Player Viewport */}
      <div
        className={`relative bg-[#07090D] w-full flex items-center justify-center overflow-hidden ${
          metadata.hasVideo ? 'aspect-video max-h-[380px]' : 'h-[205px] sm:h-[225px]'
        }`}
      >
        <video
          ref={mediaRef}
          src={mediaUrl}
          playsInline
          preload="metadata"
          muted={isMuted}
          poster={hasFrame ? undefined : TRANSPARENT_POSTER}
          onTimeUpdate={onTimeUpdate}
          onLoadedMetadata={onLoadedMetadata}
          onLoadedData={() => setHasFrame(true)}
          onSeeked={() => setHasFrame(true)}
          onPlay={() => onPlayStateChange(true)}
          onPause={() => onPlayStateChange(false)}
          onEnded={() => onPlayStateChange(false)}
          onClick={onTogglePlay}
          className={`w-full h-full object-contain cursor-pointer ${metadata.hasVideo ? 'block' : 'hidden'}`}
        />

        {metadata.hasVideo && !hasFrame && !isPlaying && (
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label="Play video"
            className="press-smooth absolute inset-0 flex items-center justify-center bg-[#07090D]/60 cursor-pointer"
          >
            <span className="glass-hotbar w-14 h-14 rounded-full flex items-center justify-center text-white">
              <Play className="w-6 h-6 fill-current ml-0.5" aria-hidden="true" />
            </span>
          </button>
        )}

        {!metadata.hasVideo && (
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
            className="relative w-full h-full flex flex-col items-center justify-center gap-3.5 px-6 text-center cursor-pointer overflow-hidden"
          >
            {/* Subtle dynamic ambient wash behind audio waveform deck */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
                isPlaying ? 'opacity-100 scale-105' : 'opacity-70 scale-100'
              }`}
              style={{
                background: 'radial-gradient(circle at 50% 45%, var(--ambient-a) 0%, transparent 62%)',
              }}
            />
            <div
              className={`relative w-16 h-16 rounded-full bg-white/[0.08] backdrop-blur-xl border border-white/[0.16] flex items-center justify-center transition-transform duration-300 ${
                isPlaying ? 'scale-105' : 'scale-100'
              }`}
              style={{
                color: 'var(--accent-text-dark)',
                boxShadow: '0 8px 28px -6px var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.24)',
              }}
            >
              <Headphones className="w-7 h-7" aria-hidden="true" />
            </div>
            <div className="relative max-w-md flex flex-col items-center">
              <p className="font-display text-base sm:text-lg font-semibold text-[#F4F6F9] truncate max-w-[85vw]">
                {metadata.fileName}
              </p>
              <p
                className="mt-2 inline-flex items-center px-3.5 py-1 rounded-full bg-white/[0.07] border border-white/[0.14] backdrop-blur-md font-mono-num text-lg sm:text-xl font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]"
                style={{ color: 'var(--accent-text-dark)' }}
              >
                {formatTimecode(currentTime, { showMillis: true })}
              </p>
            </div>
          </button>
        )}
      </div>

      {/* Floating Glass Pill Transport Hotbar */}
      <div className="px-3 sm:px-4 py-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="glass-track inline-flex items-center gap-0.5 sm:gap-1 p-1.5 rounded-full">
          <button
            type="button"
            onClick={() => onSeekRelative(-5)}
            aria-label="Back 5 seconds"
            className="press-smooth inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full text-slate-700 dark:text-[#D5DAE2] hover:bg-white/70 dark:hover:bg-white/[0.1] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause playback' : 'Play media'}
            className="glass-accent-pill inline-flex items-center justify-center w-11 h-11 rounded-full text-white cursor-pointer shrink-0"
          >
            {isPlaying ? (
              <Pause className="w-5 h-5 fill-current" aria-hidden="true" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSeekRelative(5)}
            aria-label="Forward 5 seconds"
            className="press-smooth inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full text-slate-700 dark:text-[#D5DAE2] hover:bg-white/70 dark:hover:bg-white/[0.1] cursor-pointer"
          >
            <RotateCw className="w-4 h-4" aria-hidden="true" />
          </button>

          <div className="w-px h-5 bg-slate-900/10 dark:bg-white/10 mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={onCycleSpeed}
            aria-label={`Playback speed ${playbackRate}x, click to change`}
            className="press-smooth inline-flex items-center justify-center h-9 px-2.5 sm:px-3 rounded-full font-mono-num text-xs font-semibold text-slate-700 dark:text-[#D5DAE2] hover:bg-white/70 dark:hover:bg-white/[0.1] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {playbackRate}×
          </button>

          <button
            type="button"
            onClick={onToggleLoop}
            aria-label={isLoopingClip ? 'Disable active clip loop' : 'Loop active clip'}
            aria-pressed={isLoopingClip}
            title="Loop active clip"
            className={`press-smooth inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full cursor-pointer ${
              isLoopingClip
                ? 'bg-accent-soft text-accent'
                : 'text-slate-700 dark:text-[#D5DAE2] hover:bg-white/70 dark:hover:bg-white/[0.1]'
            }`}
          >
            <Repeat className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            className="press-smooth inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full text-slate-700 dark:text-[#D5DAE2] hover:bg-white/70 dark:hover:bg-white/[0.1] cursor-pointer"
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Precision cut marker pill hotbar */}
        <div className="glass-track inline-flex items-center gap-1 p-1.5 rounded-full">
          <button
            type="button"
            onClick={onSetInPoint}
            className="glass-pill-btn h-9 px-3.5 rounded-full text-xs font-semibold text-slate-700 dark:text-[#DCE1E8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Set In
          </button>
          <button
            type="button"
            onClick={onSetOutPoint}
            className="glass-pill-btn h-9 px-3.5 rounded-full text-xs font-semibold text-slate-700 dark:text-[#DCE1E8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Set Out
          </button>
          <button
            type="button"
            disabled={!canSplitAtPlayhead}
            onClick={onSplitAtPlayhead}
            className="glass-ink-pill inline-flex items-center gap-1.5 h-9 px-4 rounded-full disabled:opacity-35 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Scissors className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Split</span>
          </button>
        </div>
      </div>

      {/* Clean Metadata Strip */}
      <div className="px-4 py-2.5 border-t border-black/[0.06] dark:border-white/[0.07] bg-white/[0.28] dark:bg-white/[0.02] flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-[#98A1B0]">
        <span className="font-semibold text-slate-900 dark:text-[#E7E9ED] truncate max-w-[260px]" title={metadata.fileName}>
          {metadata.fileName}
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-mono-num">{metadata.formatName}</span>
        {metadata.width && metadata.height && (
          <>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              {metadata.width}×{metadata.height}
            </span>
          </>
        )}
        {metadata.fps && (
          <>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num text-slate-900 dark:text-[#F1F3F5]">
              {formatFps(metadata.fps)}
              {metadata.fpsIsConstant === false ? ' VFR' : ''}
            </span>
          </>
        )}
        {codecSummary && (
          <>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{codecSummary}</span>
          </>
        )}
        <span aria-hidden="true">·</span>
        <span className="font-mono-num">{formatDurationCompact(metadata.duration)}</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono-num">{formatFileSize(metadata.fileSize)}</span>
        {metadata.totalBitrate && (
          <span className="hidden sm:inline-flex items-center gap-x-2.5">
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{formatBitrate(metadata.totalBitrate)}</span>
          </span>
        )}
      </div>
    </div>
  );
};
