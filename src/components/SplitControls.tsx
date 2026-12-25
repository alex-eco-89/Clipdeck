import React, { useState } from 'react';
import { Plus, Scissors, Sparkles } from 'lucide-react';
import type { ExportSettings, SplitMode } from '../types';
import { formatDurationCompact, parseTimecode } from '../utils/timecode';

interface SplitControlsProps {
  duration: number;
  settings: ExportSettings;
  isRealAudioWaveform: boolean;
  onUpdateSettings: (patch: Partial<ExportSettings>) => void;
  onApplySplit: (mode: SplitMode, overrideDurationSec?: number) => void;
  onAddCustomClip: () => void;
}

export const SplitControls: React.FC<SplitControlsProps> = ({
  duration,
  settings,
  isRealAudioWaveform,
  onUpdateSettings,
  onApplySplit,
  onAddCustomClip,
}) => {
  const [customInput, setCustomInput] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);

  const isShortClip = duration > 0 && duration < 180;
  const presets = isShortClip
    ? [
        { label: '10s', sec: 10 },
        { label: '15s', sec: 15 },
        { label: '30s', sec: 30 },
        { label: '1m', sec: 60 },
      ]
    : [
        { label: '3m', sec: 180 },
        { label: '4m', sec: 240 },
        { label: '5m', sec: 300 },
        { label: '10m', sec: 600 },
      ];

  const handleApplyCustom = () => {
    const parsed = parseTimecode(customInput);
    if (parsed == null || parsed < 3) {
      setCustomError('Enter MM:SS or seconds (at least 3s)');
      return;
    }
    setCustomError(null);
    onUpdateSettings({ defaultDurationSec: parsed, splitMode: 'fixed' });
    onApplySplit('fixed', parsed);
  };

  return (
    <div className="glass-panel rounded-[28px] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Sliding Liquid Glass Segmented Mode Pill */}
        <div
          className="glass-track relative inline-grid grid-cols-2 items-center p-1 rounded-full shrink-0"
          role="tablist"
          aria-label="Split mode"
        >
          <span
            aria-hidden="true"
            className="glass-active-pill pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full"
            style={{
              transform: `translate3d(${settings.splitMode === 'smart' ? '100%' : '0%'}, 0, 0)`,
            }}
          />
          <button
            type="button"
            role="tab"
            aria-selected={settings.splitMode === 'fixed'}
            onClick={() => onUpdateSettings({ splitMode: 'fixed' })}
            className={`relative z-10 px-3 sm:px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors duration-200 cursor-pointer ${
              settings.splitMode === 'fixed'
                ? 'text-slate-950 dark:text-white'
                : 'text-slate-600 dark:text-[#98A1B0] hover:text-slate-900 dark:hover:text-[#E7E9ED]'
            }`}
          >
            Fixed length
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={settings.splitMode === 'smart'}
            onClick={() => onUpdateSettings({ splitMode: 'smart' })}
            className={`relative z-10 inline-flex items-center justify-center gap-1 px-3 sm:px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors duration-200 cursor-pointer ${
              settings.splitMode === 'smart'
                ? 'text-slate-950 dark:text-white'
                : 'text-slate-600 dark:text-[#98A1B0] hover:text-slate-900 dark:hover:text-[#E7E9ED]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Smart</span>
            <span className="hidden sm:inline">pause</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onAddCustomClip}
          className="glass-pill-btn inline-flex items-center gap-1.5 h-9 sm:h-10 px-3.5 sm:px-4 rounded-full text-xs font-semibold text-slate-700 dark:text-[#DCE1E8] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add clip</span>
        </button>
      </div>

      {settings.splitMode === 'fixed' ? (
        <div key="fixed" className="animate-view-enter space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-[#98A1B0] mr-0.5">Clip length:</span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {presets.map((p) => {
                const active = Math.abs(settings.defaultDurationSec - p.sec) < 0.5;
                return (
                  <button
                    key={p.sec}
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ defaultDurationSec: p.sec });
                      onApplySplit('fixed', p.sec);
                    }}
                    className={`h-9 sm:h-10 min-w-[50px] sm:min-w-[54px] px-3.5 sm:px-4 rounded-full font-mono-num text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'glass-accent-pill text-white'
                        : 'glass-pill-btn text-slate-800 dark:text-[#DCE1E8]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-auto pt-1 sm:pt-0">
              <label htmlFor="custom-length-input" className="sr-only">
                Custom segment length in MM:SS or seconds
              </label>
              <input
                id="custom-length-input"
                type="text"
                value={customInput}
                onChange={(e) => {
                  setCustomInput(e.target.value);
                  if (customError) setCustomError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleApplyCustom();
                }}
                placeholder="Custom (e.g. 03:30)"
                className="glass-input flex-1 sm:flex-none sm:w-32 h-10 px-3.5 rounded-full font-mono-num text-xs text-slate-900 dark:text-[#F1F3F5] placeholder:text-slate-400 dark:placeholder:text-[#6B7586]"
              />
              <button
                type="button"
                onClick={handleApplyCustom}
                className="glass-ink-pill inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Split</span>
              </button>
            </div>
          </div>

          {customError && (
            <p className="text-xs text-red-600 dark:text-red-400 px-1" role="alert">
              {customError}
            </p>
          )}
        </div>
      ) : (
        <div key="smart" className="animate-view-enter space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-[#98A1B0] max-w-md leading-relaxed">
              {isRealAudioWaveform
                ? 'Places each cut at the quietest pause between your min and max range so speakers are not cut mid-sentence.'
                : 'Audio waveform decode is skipped in Low-Memory Safe Mode for large files. Cuts fall back to clean target intervals.'}
            </p>
            <button
              type="button"
              onClick={() => onApplySplit('smart')}
              className="glass-accent-pill inline-flex items-center gap-1.5 h-11 px-5 rounded-full text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Find quiet cuts</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-1">
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-[#98A1B0]">
                Min length ({formatDurationCompact(isShortClip ? Math.min(10, settings.smartMinSec) : settings.smartMinSec)})
              </span>
              <input
                type="range"
                min={isShortClip ? 5 : 60}
                max={isShortClip ? Math.max(15, Math.floor(duration * 0.5)) : 360}
                step={isShortClip ? 1 : 15}
                value={isShortClip ? Math.min(10, settings.smartMinSec) : settings.smartMinSec}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onUpdateSettings({
                    smartMinSec: val,
                    smartMaxSec: Math.max(val + (isShortClip ? 3 : 30), settings.smartMaxSec),
                  });
                }}
                className="studio-range w-full mt-2.5"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-[#98A1B0]">
                Max length ({formatDurationCompact(isShortClip ? Math.min(Math.max(18, settings.smartMaxSec), Math.ceil(duration * 0.85)) : settings.smartMaxSec)})
              </span>
              <input
                type="range"
                min={isShortClip ? 10 : 120}
                max={isShortClip ? Math.max(20, Math.floor(duration * 0.9)) : 600}
                step={isShortClip ? 1 : 15}
                value={isShortClip ? Math.min(Math.max(18, settings.smartMaxSec), Math.ceil(duration * 0.85)) : settings.smartMaxSec}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onUpdateSettings({
                    smartMaxSec: val,
                    smartMinSec: Math.min(settings.smartMinSec, val - (isShortClip ? 3 : 30)),
                  });
                }}
                className="studio-range w-full mt-2.5"
              />
            </label>
          </div>
        </div>
      )}

      {/* Optional overlap lead-in pill hotbar */}
      <div className="pt-3.5 border-t border-black/[0.06] dark:border-white/[0.07] flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-600 dark:text-[#98A1B0] mr-0.5">Context overlap:</span>
        <div className="glass-track inline-flex items-center gap-1 p-1 rounded-full">
          {[0, 2, 3, 5].map((sec) => {
            const active = settings.overlapSec === sec;
            return (
              <button
                key={sec}
                type="button"
                onClick={() => onUpdateSettings({ overlapSec: sec })}
                className={`press-smooth h-8 px-3 rounded-full font-mono-num text-xs transition-all duration-200 cursor-pointer ${
                  active
                    ? 'glass-ink-pill font-semibold'
                    : 'text-slate-600 dark:text-[#98A1B0] hover:bg-white/60 dark:hover:bg-white/[0.08]'
                }`}
              >
                {sec === 0 ? 'Off' : `${sec}s`}
              </button>
            );
          })}
        </div>
        <span className="text-[11px] text-slate-500 dark:text-[#8690A0] ml-auto hidden sm:inline">
          Repeats last few seconds on the next clip
        </span>
      </div>
    </div>
  );
};
