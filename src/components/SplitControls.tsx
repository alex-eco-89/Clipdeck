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
    <div className="rounded-2xl border border-slate-200 dark:border-[#252A33] bg-white dark:bg-[#13161B] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Segmented mode control (interactive buttons) */}
        <div
          className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#0E1115] border border-slate-200 dark:border-[#222730]"
          role="tablist"
          aria-label="Split mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={settings.splitMode === 'fixed'}
            onClick={() => onUpdateSettings({ splitMode: 'fixed' })}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              settings.splitMode === 'fixed'
                ? 'bg-white dark:bg-[#1E232D] text-slate-900 dark:text-[#F1F3F5]'
                : 'text-slate-600 dark:text-[#949BA6] hover:text-slate-900 dark:hover:text-[#E7E9ED]'
            }`}
          >
            Fixed length
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={settings.splitMode === 'smart'}
            onClick={() => onUpdateSettings({ splitMode: 'smart' })}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              settings.splitMode === 'smart'
                ? 'bg-white dark:bg-[#1E232D] text-slate-900 dark:text-[#F1F3F5]'
                : 'text-slate-600 dark:text-[#949BA6] hover:text-slate-900 dark:hover:text-[#E7E9ED]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Smart pause</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onAddCustomClip}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-[#29303B] text-xs font-medium text-slate-700 dark:text-[#D1D5DC] hover:bg-slate-50 dark:hover:bg-[#1B2029] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add clip</span>
        </button>
      </div>

      {settings.splitMode === 'fixed' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-[#949BA6] mr-1">Clip length:</span>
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
                  className={`min-h-[40px] min-w-[52px] px-3 rounded-lg font-mono-num text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#E5482E] text-white'
                      : 'bg-slate-100 dark:bg-[#1A1E26] text-slate-800 dark:text-[#D7DCE3] hover:bg-slate-200 dark:hover:bg-[#232833]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}

            <div className="flex items-center gap-1.5 ml-auto">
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
                placeholder="e.g. 03:30"
                className="w-24 min-h-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-[#2C3340] bg-white dark:bg-[#0E1115] font-mono-num text-xs text-slate-900 dark:text-[#F1F3F5] placeholder:text-slate-400 dark:placeholder:text-[#667080] focus:outline-none focus:border-[#E5482E]"
              />
              <button
                type="button"
                onClick={handleApplyCustom}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg bg-slate-900 dark:bg-[#F1F3F5] text-white dark:text-[#0B0D10] text-xs font-semibold whitespace-nowrap shrink-0 hover:opacity-90 cursor-pointer"
              >
                <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Split</span>
              </button>
            </div>
          </div>

          {customError && (
            <p className="text-xs text-red-600 dark:text-red-400" role="alert">
              {customError}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-[#949BA6] max-w-md leading-relaxed">
              {isRealAudioWaveform
                ? 'Places each cut at the quietest pause between your min and max range so speakers are not cut mid-sentence.'
                : 'Audio waveform decode is skipped in Low-Memory Safe Mode for large files. Cuts fall back to clean target intervals.'}
            </p>
            <button
              type="button"
              onClick={() => onApplySplit('smart')}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#E5482E] hover:bg-[#D13F27] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Find quiet cuts</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <label className="block">
              <span className="text-xs text-slate-600 dark:text-[#949BA6]">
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
                className="studio-range w-full mt-2"
              />
            </label>

            <label className="block">
              <span className="text-xs text-slate-600 dark:text-[#949BA6]">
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
                className="studio-range w-full mt-2"
              />
            </label>
          </div>
        </div>
      )}

      {/* Optional overlap lead-in row */}
      <div className="pt-3 border-t border-slate-100 dark:border-[#1E232C] flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-600 dark:text-[#949BA6] mr-1">Context overlap:</span>
        {[0, 2, 3, 5].map((sec) => {
          const active = settings.overlapSec === sec;
          return (
            <button
              key={sec}
              type="button"
              onClick={() => onUpdateSettings({ overlapSec: sec })}
              className={`min-h-[34px] px-2.5 rounded-md font-mono-num text-xs transition-colors cursor-pointer ${
                active
                  ? 'bg-slate-900 dark:bg-[#F1F3F5] text-white dark:text-[#0B0D10] font-semibold'
                  : 'text-slate-600 dark:text-[#949BA6] hover:bg-slate-100 dark:hover:bg-[#1D222B]'
              }`}
            >
              {sec === 0 ? 'Off' : `${sec}s`}
            </button>
          );
        })}
        <span className="text-[11px] text-slate-500 dark:text-[#7E8694] ml-auto hidden sm:inline">
          Repeats last few seconds on the next clip
        </span>
      </div>
    </div>
  );
};
