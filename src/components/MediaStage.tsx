import React from 'react';
import {
  Headphones,
  Pause,
  Play,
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
  currentTime: number;
  playbackRate: number;
  canSplitAtPlayhead: boolean;
  onTogglePlay: () => void;
  onSeekRelative: (deltaSec: number) => void;
  onToggleMute: () => void;
  onCycleSpeed: () => void;
  onSplitAtPlayhead: () => void;
  onSetInPoint: () => void;
  onSetOutPoint: () => void;
  onTimeUpdate: () => void;
  onLoadedMetadata: () => void;
  onPlayStateChange: (playing: boolean) => void;
}

export const MediaStage: React.FC<MediaStageProps> = ({
  mediaUrl,
  metadata,
  mediaRef,
  isPlaying,
  isMuted,
  currentTime,
  playbackRate,
  canSplitAtPlayhead,
  onTogglePlay,
  onSeekRelative,
  onToggleMute,
  onCycleSpeed,
  onSplitAtPlayhead,
  onSetInPoint,
  onSetOutPoint,
  onTimeUpdate,
  onLoadedMetadata,
  onPlayStateChange,
}) => {
  const codecSummary = [
    metadata.videoCodec ? metadata.videoCodec.toUpperCase() : null,
    metadata.audioCodec ? metadata.audioCodec.toUpperCase() : null,
  ]
    .filter(Boolean)
    .join(' / ');

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-[#252A33] bg-white dark:bg-[#13161B] overflow-hidden">
      {/* Player Viewport */}
      <div
        className={`relative bg-[#080A0D] w-full flex items-center justify-center ${
          metadata.hasVideo ? 'aspect-video max-h-[380px]' : 'h-[195px] sm:h-[215px]'
        }`}
      >
        <video
          ref={mediaRef}
          src={mediaUrl}
          playsInline
          preload="metadata"
          muted={isMuted}
          onTimeUpdate={onTimeUpdate}
          onLoadedMetadata={onLoadedMetadata}
          onPlay={() => onPlayStateChange(true)}
          onPause={() => onPlayStateChange(false)}
          onEnded={() => onPlayStateChange(false)}
          onClick={onTogglePlay}
          className={`w-full h-full object-contain cursor-pointer ${metadata.hasVideo ? 'block' : 'hidden'}`}
        />

        {!metadata.hasVideo && (
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
            className="w-full h-full flex flex-col items-center justify-center gap-3 px-6 text-center cursor-pointer"
          >
            <div className="w-14 h-14 rounded-2xl bg-[#161A22] border border-[#262C37] flex items-center justify-center text-[#E5482E]">
              <Headphones className="w-7 h-7" aria-hidden="true" />
            </div>
            <div className="max-w-md">
              <p className="font-display text-base sm:text-lg font-semibold text-[#F1F3F5] truncate">
                {metadata.fileName}
              </p>
              <p className="mt-1 font-mono-num text-xl sm:text-2xl font-medium text-[#E5482E]">
                {formatTimecode(currentTime, { showMillis: true })}
              </p>
            </div>
          </button>
        )}
      </div>

      {/* Transport Bar */}
      <div className="px-3 sm:px-4 py-3 border-t border-slate-200 dark:border-[#1E232C] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => onSeekRelative(-5)}
            aria-label="Back 5 seconds"
            className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl text-slate-700 dark:text-[#D1D5DC] hover:bg-slate-100 dark:hover:bg-[#1D222B] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause playback' : 'Play media'}
            className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#E5482E] hover:bg-[#D13F27] text-white transition-transform active:scale-95 cursor-pointer shrink-0"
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
            className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl text-slate-700 dark:text-[#D1D5DC] hover:bg-slate-100 dark:hover:bg-[#1D222B] transition-colors cursor-pointer"
          >
            <RotateCw className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onCycleSpeed}
            aria-label={`Playback speed ${playbackRate}x, click to change`}
            className="inline-flex items-center justify-center min-h-[40px] px-2.5 rounded-lg font-mono-num text-xs font-medium text-slate-700 dark:text-[#CBD2DC] hover:bg-slate-100 dark:hover:bg-[#1D222B] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {playbackRate}×
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl text-slate-700 dark:text-[#D1D5DC] hover:bg-slate-100 dark:hover:bg-[#1D222B] transition-colors cursor-pointer"
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Precision cut markers */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onSetInPoint}
            className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-[#29303B] text-xs font-medium text-slate-700 dark:text-[#D1D5DC] hover:bg-slate-100 dark:hover:bg-[#1D222B] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Set In
          </button>
          <button
            type="button"
            onClick={onSetOutPoint}
            className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-[#29303B] text-xs font-medium text-slate-700 dark:text-[#D1D5DC] hover:bg-slate-100 dark:hover:bg-[#1D222B] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Set Out
          </button>
          <button
            type="button"
            disabled={!canSplitAtPlayhead}
            onClick={onSplitAtPlayhead}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg bg-slate-900 dark:bg-[#F1F3F5] text-white dark:text-[#0B0D10] disabled:opacity-40 text-xs font-semibold whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Scissors className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Split</span>
          </button>
        </div>
      </div>

      {/* Unboxed Metadata Readout (Zero-Pill Discipline) */}
      <div className="px-4 py-2.5 border-t border-slate-100 dark:border-[#1B2028] flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-[#949BA6]">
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
