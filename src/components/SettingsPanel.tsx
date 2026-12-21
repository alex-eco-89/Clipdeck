import React from 'react';
import { Moon, ShieldCheck, Smartphone, Sun } from 'lucide-react';
import type { BoundaryPolicy, ExportSettings, MediaMetadata, OutputContainer } from '../types';
import { buildSegmentFilename } from '../utils/timecode';
import { PWAInstallButton } from './PWAInstallButton';
import { OwnerSignature } from './OwnerSignature';

interface SettingsPanelProps {
  settings: ExportSettings;
  metadata: MediaMetadata | null;
  onUpdateSettings: (patch: Partial<ExportSettings>) => void;
}

const CONTAINER_OPTIONS: Array<{ value: OutputContainer; label: string }> = [
  { value: 'original', label: 'Keep original (recommended, zero loss)' },
  { value: 'mp4', label: 'MP4' },
  { value: 'mov', label: 'MOV (QuickTime)' },
  { value: 'webm', label: 'WebM' },
  { value: 'mkv', label: 'MKV' },
  { value: 'm4a', label: 'M4A (audio)' },
  { value: 'mp3', label: 'MP3 (audio)' },
  { value: 'wav', label: 'WAV (audio)' },
];

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  settings,
  metadata,
  onUpdateSettings,
}) => {
  const previewName = buildSegmentFilename(settings.filenameTemplate, {
    baseName: metadata?.baseName ?? 'My_Podcast_Ep12',
    index: 1,
    totalCount: 12,
    title: 'Part 1',
    start: 0,
    end: settings.defaultDurationSec,
    extension: settings.audioOnly
      ? '.m4a'
      : settings.outputContainer === 'original'
        ? metadata?.fileExtension ?? '.mp4'
        : `.${settings.outputContainer}`,
  });

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-[#252A33] bg-white dark:bg-[#13161B] p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F1F3F5]">
            Lossless export settings
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#949BA6]">
            Stream-copy mode preserves original resolution, codec, bitrate, and exact frame rate.
          </p>
        </div>

        {/* Output format */}
        <label className="block">
          <span className="text-sm font-medium text-slate-900 dark:text-[#E7E9ED]">Output container</span>
          <select
            value={settings.outputContainer}
            onChange={(e) => onUpdateSettings({ outputContainer: e.target.value as OutputContainer })}
            className="mt-1.5 w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-[#2D3441] bg-white dark:bg-[#0E1115] text-sm text-slate-900 dark:text-[#F1F3F5] focus:outline-none focus:border-[#E5482E]"
          >
            {CONTAINER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {/* Filename template */}
        <label className="block">
          <span className="text-sm font-medium text-slate-900 dark:text-[#E7E9ED]">Filename pattern</span>
          <input
            type="text"
            value={settings.filenameTemplate}
            onChange={(e) => onUpdateSettings({ filenameTemplate: e.target.value })}
            placeholder="{title}_part{part}"
            className="mt-1.5 w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-[#2D3441] bg-white dark:bg-[#0E1115] font-mono-num text-sm text-slate-900 dark:text-[#F1F3F5] focus:outline-none focus:border-[#E5482E]"
          />
          <p className="mt-1.5 text-xs text-slate-500 dark:text-[#949BA6]">
            Tokens: <span className="font-mono-num">{'{title}'} {'{part}'} {'{n}'} {'{start}'} {'{end}'} {'{dur}'}</span>
          </p>
          <p className="mt-1 text-xs text-slate-700 dark:text-[#CBD2DC] font-mono-num truncate">
            Preview: {previewName}
          </p>
        </label>

        {/* Keyframe policy */}
        <div className="space-y-2">
          <span className="text-sm font-medium text-slate-900 dark:text-[#E7E9ED]">
            Keyframe cut behavior
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {([
              {
                value: 'expand' as BoundaryPolicy,
                title: 'Keep all frames (expand)',
                desc: 'Starts at the keyframe right before your cut so zero seconds are dropped.',
              },
              {
                value: 'shrink' as BoundaryPolicy,
                title: 'Stay strictly inside (shrink)',
                desc: 'Only includes packets fully inside your selected start and end times.',
              },
            ]).map((item) => {
              const active = settings.boundaryPolicy === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => onUpdateSettings({ boundaryPolicy: item.value })}
                  className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? 'border-[#E5482E] bg-[#E5482E]/[0.08]'
                      : 'border-slate-200 dark:border-[#252A33] hover:bg-slate-50 dark:hover:bg-[#191D25]'
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-[#F1F3F5]">{item.title}</p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-[#949BA6] leading-relaxed">{item.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Toggles */}
        <div className="pt-2 border-t border-slate-100 dark:border-[#1E232C] divide-y divide-slate-100 dark:divide-[#1E232C]">
          <ToggleRow
            label="Audio-only lossless extract"
            description="Drop video track and save only the original audio stream (smaller podcast clips)."
            checked={settings.audioOnly}
            onChange={(val) => onUpdateSettings({ audioOnly: val })}
          />
          <ToggleRow
            label="Snap cuts to keyframes"
            description="Indexes keyframes lazily so each clip starts cleanly with zero frozen opening frames."
            checked={settings.snapToKeyframes}
            onChange={(val) => onUpdateSettings({ snapToKeyframes: val })}
          />
        </div>
      </div>

      {/* Device stability section */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#252A33] bg-white dark:bg-[#13161B] p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Smartphone className="w-5 h-5 text-[#E5482E] shrink-0" aria-hidden="true" />
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F1F3F5]">
              Phone stability &amp; install
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#949BA6]">
              Tuned for smooth, reliable exports on mobile devices.
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-[#1E232C]">
          <ToggleRow
            label="Low-memory safe mode"
            description="Skips full audio decoding on large videos and disables RAM-heavy Fast Start buffering."
            checked={settings.lowMemoryMode}
            onChange={(val) => onUpdateSettings({ lowMemoryMode: val })}
          />
          <ToggleRow
            label="Keep screen awake during batches"
            description="Prevents Android from sleeping and pausing sequential clip exports."
            checked={settings.keepAwake}
            onChange={(val) => onUpdateSettings({ keepAwake: val })}
          />
        </div>

        <label className="block pt-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-slate-900 dark:text-[#E7E9ED]">Batch download spacing</span>
            <span className="font-mono-num text-xs text-slate-600 dark:text-[#949BA6]">
              {settings.batchDelayMs} ms
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-[#949BA6] mt-0.5">
            Gives Android Chrome time to save each file before starting the next one.
          </p>
          <input
            type="range"
            min={200}
            max={2500}
            step={150}
            value={settings.batchDelayMs}
            onChange={(e) => onUpdateSettings({ batchDelayMs: Number(e.target.value) })}
            className="studio-range w-full mt-2.5"
          />
        </label>

        {/* Theme toggle */}
        <div className="pt-4 border-t border-slate-100 dark:border-[#1E232C] flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-[#E7E9ED]">Appearance</p>
            <p className="text-xs text-slate-500 dark:text-[#949BA6]">
              Switch to Light mode for bright outdoor legibility.
            </p>
          </div>
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#0E1115] border border-slate-200 dark:border-[#222730]">
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'dark' })}
              aria-label="Dark theme"
              aria-pressed={settings.theme === 'dark'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                settings.theme === 'dark'
                  ? 'bg-white dark:bg-[#1E232D] text-slate-900 dark:text-[#F1F3F5]'
                  : 'text-slate-600 dark:text-[#949BA6]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Dark</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'light' })}
              aria-label="Light theme"
              aria-pressed={settings.theme === 'light'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                settings.theme === 'light'
                  ? 'bg-white dark:bg-[#1E232D] text-slate-900 dark:text-[#F1F3F5]'
                  : 'text-slate-600 dark:text-[#949BA6]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Light</span>
            </button>
          </div>
        </div>

        <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#176844] dark:text-[#5DD39E]">
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Files never leave your device</span>
          </div>
          <div className="sm:w-52">
            <PWAInstallButton variant="panel" />
          </div>
        </div>
      </div>

      {/* Owner & Creator Signature Plaque */}
      <OwnerSignature variant="showcase" />
    </div>
  );
};

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, description, checked, onChange }) => (
  <div className="py-3.5 flex items-start justify-between gap-4">
    <div className="min-w-0">
      <p className="text-sm font-medium text-slate-900 dark:text-[#E7E9ED]">{label}</p>
      <p className="text-xs text-slate-500 dark:text-[#949BA6] mt-0.5 leading-relaxed">{description}</p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 rounded-full transition-colors cursor-pointer ${
        checked ? 'bg-[#E5482E]' : 'bg-slate-300 dark:bg-[#2B313C]'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform mt-1 ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  </div>
);
