import React, { useState } from 'react';
import {
  Check,
  FolderOpen,
  HardDrive,
  Keyboard,
  Lock,
  Moon,
  Palette,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
} from 'lucide-react';
import type { BoundaryPolicy, ExportSettings, MediaMetadata, OutputContainer, SaveDestination } from '../types';
import { buildSegmentFilename } from '../utils/timecode';
import { THEME_PALETTES } from '../utils/exportTools';
import { SAVE_DESTINATIONS } from '../utils/saveDestinations';
import { getDraftCount } from '../utils/storage';
import { PWAInstallButton } from './PWAInstallButton';
import { OwnerSignature } from './OwnerSignature';

interface SettingsPanelProps {
  settings: ExportSettings;
  metadata: MediaMetadata | null;
  pickedFolderName: string | null;
  onUpdateSettings: (patch: Partial<ExportSettings>) => void;
  onPickFolder: () => void;
  onClearLocalData: () => void;
  onOpenShortcuts: () => void;
}

const CONTAINER_OPTIONS: Array<{ value: OutputContainer; label: string }> = [
  { value: 'original', label: 'Keep original (zero loss)' },
  { value: 'mp4', label: 'MP4' },
  { value: 'mov', label: 'MOV (QuickTime)' },
  { value: 'webm', label: 'WebM' },
  { value: 'mkv', label: 'MKV' },
  { value: 'm4a', label: 'M4A (audio)' },
  { value: 'mp3', label: 'MP3 (audio)' },
  { value: 'wav', label: 'WAV (audio)' },
];

const TEMPLATE_PRESETS = [
  { label: 'Title + Part', value: '{title}_part{part}' },
  { label: 'Part + Clip', value: '{part}_{clip}' },
  { label: 'Time Range', value: '{title}_{start}-{end}' },
  { label: 'Clip + Length', value: '{clip}_{dur}' },
];

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  settings,
  metadata,
  pickedFolderName,
  onUpdateSettings,
  onPickFolder,
  onClearLocalData,
  onOpenShortcuts,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);
  const draftCount = getDraftCount();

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
      {/* Appearance & OS-Style Color Palettes */}
      <div className="glass-panel rounded-[28px] p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-accent-soft border border-accent-soft flex items-center justify-center text-accent shrink-0">
              <Palette className="w-4.5 h-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F1F3F5]">
                Themes &amp; Color Palettes
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#98A1B0]">
                Pick a mode and OS-inspired accent palette across every hotbar.
              </p>
            </div>
          </div>

          <div className="glass-track relative inline-grid grid-cols-2 items-center p-1 rounded-full shrink-0">
            <span
              aria-hidden="true"
              className="glass-active-pill pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full"
              style={{
                transform: `translate3d(${settings.theme === 'light' ? '100%' : '0%'}, 0, 0)`,
              }}
            />
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'dark' })}
              aria-label="Dark theme"
              aria-pressed={settings.theme === 'dark'}
              className={`relative z-10 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors duration-200 cursor-pointer ${
                settings.theme === 'dark'
                  ? 'text-slate-950 dark:text-white'
                  : 'text-slate-600 dark:text-[#98A1B0]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Dark</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'light' })}
              aria-label="Light theme"
              aria-pressed={settings.theme === 'light'}
              className={`relative z-10 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors duration-200 cursor-pointer ${
                settings.theme === 'light'
                  ? 'text-slate-950 dark:text-white'
                  : 'text-slate-600 dark:text-[#98A1B0]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Light</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {THEME_PALETTES.map((p) => {
            const active = settings.palette === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onUpdateSettings({ palette: p.id })}
                aria-pressed={active}
                data-testid={`palette-${p.id}`}
                className={`press-smooth flex items-center gap-3 p-3 rounded-2xl border text-left transition-all duration-200 cursor-pointer ${
                  active
                    ? 'border-accent-soft bg-accent-soft shadow-[0_6px_18px_-8px_var(--accent-glow)]'
                    : 'border-white/60 dark:border-white/[0.1] bg-white/40 dark:bg-white/[0.04] hover:bg-white/70 dark:hover:bg-white/[0.08]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="relative w-8 h-8 rounded-full shrink-0 flex items-center justify-center shadow-inner border border-white/40"
                  style={{
                    background: `linear-gradient(135deg, ${p.swatchSecondary} 0%, ${p.swatch} 100%)`,
                  }}
                >
                  {active && <Check className="w-4 h-4 text-white drop-shadow" aria-hidden="true" />}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-slate-900 dark:text-[#F1F3F5] truncate">
                    {p.name}
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-[#98A1B0] truncate">
                    {p.styleTag}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Save Location / Export Destination */}
      <div className="glass-panel rounded-[28px] p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-accent-soft border border-accent-soft flex items-center justify-center text-accent shrink-0">
              <HardDrive className="w-4.5 h-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F1F3F5]">
                Save location
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#98A1B0]">
                Choose where exported clips are saved on your device.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {SAVE_DESTINATIONS.map((item) => {
            const active = settings.saveDestination === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  onUpdateSettings({ saveDestination: item.id as SaveDestination });
                  if (item.id === 'choose') onPickFolder();
                }}
                className={`press-smooth text-left p-3.5 rounded-2xl border transition-all duration-200 cursor-pointer ${
                  active
                    ? 'border-accent-soft bg-accent-soft shadow-[0_6px_18px_-8px_var(--accent-glow)]'
                    : 'border-white/60 dark:border-white/[0.1] bg-white/40 dark:bg-white/[0.04] hover:bg-white/65 dark:hover:bg-white/[0.08]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-[#F1F3F5]">
                    {item.label}
                  </span>
                  {active && <Check className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />}
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-[#98A1B0] leading-relaxed">
                  {item.description}
                </p>
              </button>
            );
          })}
        </div>

        {settings.saveDestination === 'choose' && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-black/[0.06] dark:border-white/[0.07]">
            <p className="text-xs text-slate-600 dark:text-[#98A1B0] truncate">
              Folder:{' '}
              <strong className="text-slate-900 dark:text-[#F1F3F5]">
                {pickedFolderName ?? 'Not selected yet'}
              </strong>
            </p>
            <button
              type="button"
              onClick={onPickFolder}
              className="glass-pill-btn inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-xs font-semibold text-slate-800 dark:text-[#F1F3F5] cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{pickedFolderName ? 'Change folder' : 'Choose folder'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Export settings */}
      <div className="glass-panel rounded-[28px] p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F1F3F5]">
            Lossless export settings
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#98A1B0]">
            Stream-copy mode preserves original resolution, codec, bitrate, and exact frame rate.
          </p>
        </div>

        {/* Output format */}
        <label className="block">
          <span className="text-sm font-medium text-slate-900 dark:text-[#E7E9ED]">Output container</span>
          <select
            value={settings.outputContainer}
            onChange={(e) => onUpdateSettings({ outputContainer: e.target.value as OutputContainer })}
            className="glass-input mt-1.5 w-full min-h-[44px] px-4 rounded-full text-sm text-slate-900 dark:text-[#F1F3F5]"
          >
            {CONTAINER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {/* Filename template + quick presets */}
        <div className="space-y-2">
          <label className="block">
            <span className="text-sm font-medium text-slate-900 dark:text-[#E7E9ED]">Filename pattern</span>
            <input
              type="text"
              maxLength={80}
              value={settings.filenameTemplate}
              onChange={(e) => onUpdateSettings({ filenameTemplate: e.target.value })}
              placeholder="{title}_part{part}"
              className="glass-input mt-1.5 w-full min-h-[44px] px-4 rounded-full font-mono-num text-sm text-slate-900 dark:text-[#F1F3F5]"
            />
          </label>
          <div className="flex flex-wrap items-center gap-1.5">
            {TEMPLATE_PRESETS.map((preset) => {
              const active = settings.filenameTemplate === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => onUpdateSettings({ filenameTemplate: preset.value })}
                  className={`h-7 px-3 rounded-full text-[11px] font-semibold cursor-pointer ${
                    active ? 'glass-accent-pill text-white' : 'glass-pill-btn text-slate-700 dark:text-[#CBD2DC]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-500 dark:text-[#98A1B0]">
            Tokens: <span className="font-mono-num">{'{title}'} {'{clip}'} {'{part}'} {'{n}'} {'{start}'} {'{end}'} {'{dur}'}</span>
          </p>
          <p className="text-xs text-slate-700 dark:text-[#CBD2DC] font-mono-num truncate">
            Preview: {previewName}
          </p>
        </div>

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
                  className={`press-smooth text-left p-4 rounded-3xl border transition-all duration-200 cursor-pointer ${
                    active
                      ? 'border-accent-soft bg-accent-soft shadow-[0_8px_20px_-10px_var(--accent-glow)]'
                      : 'border-white/60 dark:border-white/[0.1] bg-white/40 dark:bg-white/[0.04] hover:bg-white/65 dark:hover:bg-white/[0.08]'
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-[#F1F3F5]">{item.title}</p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-[#98A1B0] leading-relaxed">{item.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Toggles */}
        <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.07] divide-y divide-black/[0.05] dark:divide-white/[0.06]">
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
      <div className="glass-panel rounded-[28px] p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-full bg-accent-soft border border-accent-soft flex items-center justify-center text-accent shrink-0">
            <Smartphone className="w-4.5 h-4.5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F1F3F5]">
              Phone stability &amp; install
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#98A1B0]">
              Tuned for smooth, reliable exports on mobile devices.
            </p>
          </div>
        </div>

        <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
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
            <span className="glass-track px-2.5 py-0.5 rounded-full font-mono-num text-xs text-slate-700 dark:text-[#D1D7E0]">
              {settings.batchDelayMs} ms
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-[#98A1B0] mt-0.5">
            Gives Android Chrome time to save each file before starting the next one.
          </p>
          <input
            type="range"
            min={200}
            max={2500}
            step={150}
            value={settings.batchDelayMs}
            onChange={(e) => onUpdateSettings({ batchDelayMs: Number(e.target.value) })}
            className="studio-range w-full mt-3"
          />
        </label>

        <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#176844] dark:text-[#5DD39E]">
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Files never leave your device</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenShortcuts}
              className="hidden sm:inline-flex glass-pill-btn items-center gap-1.5 min-h-[44px] px-4 rounded-full text-xs font-semibold text-slate-700 dark:text-[#E7E9ED] cursor-pointer"
            >
              <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Shortcuts</span>
            </button>
            <div className="w-full sm:w-48">
              <PWAInstallButton variant="panel" />
            </div>
          </div>
        </div>
      </div>

      {/* Privacy & Security */}
      <div className="glass-panel rounded-[28px] p-5 sm:p-6 space-y-3.5">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-full bg-[#1F8A5B]/14 border border-[#1F8A5B]/25 flex items-center justify-center text-[#1F8A5B] dark:text-[#5DD39E] shrink-0">
            <Lock className="w-4.5 h-4.5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F1F3F5]">
              Privacy &amp; security
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#98A1B0]">
              CSP protection active · sanitized filenames &amp; exports · zero cloud uploads.
            </p>
          </div>
        </div>

        <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-600 dark:text-[#98A1B0]">
            {draftCount} saved project draft{draftCount === 1 ? '' : 's'} stored locally on this device.
          </p>

          {confirmClear ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearLocalData();
                  setConfirmClear(false);
                }}
                className="h-9 px-4 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm wipe
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="glass-pill-btn h-9 px-3.5 rounded-full text-xs font-medium text-slate-700 dark:text-[#DCE1E8] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="glass-pill-btn inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-xs font-semibold text-red-600 dark:text-red-400 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear local data</span>
            </button>
          )}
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
      <p className="text-xs text-slate-500 dark:text-[#98A1B0] mt-0.5 leading-relaxed">{description}</p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 rounded-full border transition-all duration-300 cursor-pointer ${
        checked
          ? 'border-white/25 shadow-[0_4px_14px_-4px_var(--accent-glow)]'
          : 'bg-slate-300/75 dark:bg-white/[0.12] border-black/[0.06] dark:border-white/[0.1]'
      }`}
      style={
        checked
          ? { background: 'linear-gradient(180deg, var(--accent-top) 0%, var(--accent-bot) 100%)' }
          : undefined
      }
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.22)] transform transition-transform duration-300 ease-[cubic-bezier(0.32,1.32,0.44,1)] mt-[3px] ${
          checked ? 'translate-x-[23px]' : 'translate-x-[3px]'
        }`}
      />
    </button>
  </div>
);
