import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckSquare,
  Download,
  FileJson,
  FileSpreadsheet,
  FolderOpen,
  GitMerge,
  ListOrdered,
  Loader2,
  Play,
  Share2,
  SlidersHorizontal,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ClipSegment, ExportSettings, MediaMetadata, SaveDestination } from '../types';
import { estimateSegmentBytes } from '../utils/segments';
import { SAVE_DESTINATIONS } from '../utils/saveDestinations';
import {
  formatDurationCompact,
  formatFileSize,
  formatTimecode,
  parseTimecode,
} from '../utils/timecode';

interface SegmentListProps {
  segments: ClipSegment[];
  metadata: MediaMetadata;
  settings: ExportSettings;
  activeSegmentId: string | null;
  currentTime: number;
  isBatchExporting: boolean;
  batchLabel: string | null;
  shareableSegmentId: string | null;
  pickedFolderName: string | null;
  onSelectSegment: (seg: ClipSegment) => void;
  onPreviewSegment: (seg: ClipSegment) => void;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  onSelectUnsaved: () => void;
  onRenameSegment: (id: string, title: string) => void;
  onUpdateNote: (id: string, note: string) => void;
  onUpdateBounds: (id: string, start: number, end: number) => void;
  onMergeNext: (id: string) => void;
  onDeleteSegment: (id: string) => void;
  onExportSingle: (seg: ClipSegment) => void;
  onShareSegment: (seg: ClipSegment) => void;
  onCancelCurrentExport: () => void;
  onExportBatch: () => void;
  onStopBatch: () => void;
  onCopyChapters: () => void;
  onDownloadCsv: () => void;
  onExportPlan: () => void;
  onImportPlan: (file: File) => void;
  onChangeSaveDestination: (dest: SaveDestination) => void;
  onPickFolder: () => void;
}

export const SegmentList: React.FC<SegmentListProps> = ({
  segments,
  metadata,
  settings,
  activeSegmentId,
  currentTime,
  isBatchExporting,
  batchLabel,
  shareableSegmentId,
  pickedFolderName,
  onSelectSegment,
  onPreviewSegment,
  onToggleSelect,
  onToggleSelectAll,
  onSelectUnsaved,
  onRenameSegment,
  onUpdateNote,
  onUpdateBounds,
  onMergeNext,
  onDeleteSegment,
  onExportSingle,
  onShareSegment,
  onCancelCurrentExport,
  onExportBatch,
  onStopBatch,
  onCopyChapters,
  onDownloadCsv,
  onExportPlan,
  onImportPlan,
  onChangeSaveDestination,
  onPickFolder,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [startDraft, setStartDraft] = useState('');
  const [endDraft, setEndDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [boundsError, setBoundsError] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const selectedSegments = useMemo(() => segments.filter((s) => s.selected), [segments]);
  const selectedCount = selectedSegments.length;
  const savedCount = segments.filter((s) => s.status === 'saved').length;
  const hasUnsaved = savedCount > 0 && savedCount < segments.length;
  const allSelected = segments.length > 0 && selectedCount === segments.length;
  const anyExporting = segments.some((s) => s.status === 'exporting');

  const selectedSummary = useMemo(() => {
    const totalSec = selectedSegments.reduce((acc, s) => acc + Math.max(0, s.end - s.start), 0);
    const estBytes = selectedSegments.reduce(
      (acc, s) => acc + estimateSegmentBytes(s.start, s.end, metadata.duration, metadata.fileSize),
      0
    );
    return { totalSec, estBytes };
  }, [selectedSegments, metadata.duration, metadata.fileSize]);

  const openEditor = (seg: ClipSegment) => {
    if (editingId === seg.id) {
      setEditingId(null);
      setBoundsError(null);
      return;
    }
    setEditingId(seg.id);
    setStartDraft(formatTimecode(seg.start));
    setEndDraft(formatTimecode(seg.end));
    setNoteDraft(seg.note || '');
    setBoundsError(null);
  };

  const commitBounds = (seg: ClipSegment) => {
    const s = parseTimecode(startDraft);
    const e = parseTimecode(endDraft);
    if (s == null || e == null) {
      setBoundsError('Use MM:SS or HH:MM:SS format.');
      return;
    }
    if (s >= e - 0.5) {
      setBoundsError('End must be after start by at least 1s.');
      return;
    }
    onUpdateBounds(seg.id, s, e);
    onUpdateNote(seg.id, noteDraft);
    setEditingId(null);
    setBoundsError(null);
  };

  return (
    <section
      aria-label="Segments queue"
      className="glass-panel rounded-[28px] flex flex-col overflow-hidden"
    >
      {/* Hidden JSON plan import input */}
      <input
        ref={importInputRef}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        aria-label="Import ClipDeck JSON project plan"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportPlan(f);
          e.target.value = '';
        }}
      />

      {/* Header Hotbar */}
      <div className="px-4 py-3.5 border-b border-black/[0.06] dark:border-white/[0.07] bg-white/[0.35] dark:bg-white/[0.03] backdrop-blur-xl space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F1F3F5]">
              Clips
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-[#98A1B0] font-mono-num whitespace-nowrap">
              {selectedCount > 0 ? (
                <>
                  {selectedCount}/{segments.length} · ~{formatFileSize(selectedSummary.estBytes)}
                  <span className="hidden sm:inline"> · {formatDurationCompact(selectedSummary.totalSec)}</span>
                </>
              ) : (
                <>
                  {segments.length} total{savedCount > 0 ? ` · ${savedCount} saved` : ''}
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {segments.length > 0 && (
              <button
                type="button"
                onClick={onToggleSelectAll}
                className="glass-pill-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-semibold text-slate-700 dark:text-[#DCE1E8] whitespace-nowrap cursor-pointer"
              >
                {allSelected ? (
                  <CheckSquare className="w-3.5 h-3.5 text-accent-solid" aria-hidden="true" />
                ) : (
                  <Square className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{allSelected ? 'None' : 'All'}</span>
              </button>
            )}

            {isBatchExporting ? (
              <button
                type="button"
                onClick={onStopBatch}
                className="glass-ink-pill inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Stop batch</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={selectedCount === 0 || anyExporting}
                onClick={onExportBatch}
                className="glass-accent-pill inline-flex items-center gap-1.5 h-9 px-4 rounded-full disabled:opacity-40 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Export {selectedCount > 0 ? selectedCount : 'all'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Export Utility Pill Bar */}
        {segments.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onCopyChapters}
              title="Copy YouTube/podcast chapter timestamps"
              className="glass-pill-btn inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[11px] font-semibold text-slate-700 dark:text-[#CBD2DC] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ListOrdered className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Chapters</span>
            </button>
            <button
              type="button"
              onClick={onDownloadCsv}
              title="Download CSV cue sheet"
              className="glass-pill-btn inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[11px] font-semibold text-slate-700 dark:text-[#CBD2DC] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={onExportPlan}
              title="Save cut plan as portable JSON"
              className="glass-pill-btn inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[11px] font-semibold text-slate-700 dark:text-[#CBD2DC] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileJson className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Save plan</span>
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              title="Load saved JSON cut plan"
              className="glass-pill-btn inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[11px] font-semibold text-slate-700 dark:text-[#CBD2DC] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Load plan</span>
            </button>
            {hasUnsaved && (
              <button
                type="button"
                onClick={onSelectUnsaved}
                className="glass-pill-btn inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[11px] font-semibold text-accent whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Unsaved</span>
              </button>
            )}
          </div>
        )}

        {/* Save destination selector */}
        {segments.length > 0 && (
          <div className="pt-2 border-t border-black/[0.05] dark:border-white/[0.06] space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-medium text-slate-500 dark:text-[#98A1B0]">Save to</span>
              {settings.saveDestination === 'choose' && (
                <button
                  type="button"
                  onClick={onPickFolder}
                  className="inline-flex items-center gap-1 font-semibold text-accent hover:underline cursor-pointer truncate max-w-[200px]"
                >
                  <FolderOpen className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{pickedFolderName ?? 'Pick folder…'}</span>
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {SAVE_DESTINATIONS.map((dest) => {
                const active = settings.saveDestination === dest.id;
                return (
                  <button
                    key={dest.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeSaveDestination(dest.id)}
                    title={dest.description}
                    className={`press-smooth h-7 px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                      active
                        ? 'glass-ink-pill'
                        : 'glass-pill-btn text-slate-700 dark:text-[#CBD2DC]'
                    }`}
                  >
                    {dest.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Batch progress status bar */}
      {isBatchExporting && batchLabel && (
        <div
          role="status"
          className="bg-accent-soft text-accent border-b border-accent-soft px-4 py-2.5 backdrop-blur-md flex items-center gap-2.5 text-xs font-medium"
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
          <span className="truncate">{batchLabel}</span>
        </div>
      )}

      {/* List body */}
      {segments.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-sm font-semibold text-slate-800 dark:text-[#E7E9ED]">No clips yet</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#98A1B0]">
            Pick 3m, 4m, or 5m above to split this recording automatically.
          </p>
        </div>
      ) : (
        <ul className="smooth-scroll divide-y divide-black/[0.05] dark:divide-white/[0.06] max-h-[58vh] lg:max-h-[600px] overflow-y-auto">
          {segments.map((seg, idx) => {
            const isActive = seg.id === activeSegmentId;
            const estBytes = estimateSegmentBytes(
              seg.start,
              seg.end,
              metadata.duration,
              metadata.fileSize
            );
            const dur = Math.max(0, seg.end - seg.start);
            const isEditing = editingId === seg.id;
            const canShare = shareableSegmentId === seg.id;

            return (
              <li
                key={seg.id}
                data-testid="segment-row"
                className={`px-3.5 sm:px-4 py-3 transition-colors duration-200 ${
                  isActive
                    ? 'bg-accent-soft'
                    : 'hover:bg-white/40 dark:hover:bg-white/[0.035]'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => onToggleSelect(seg.id)}
                    aria-label={seg.selected ? `Deselect ${seg.title}` : `Select ${seg.title}`}
                    aria-pressed={seg.selected}
                    className="press-smooth min-w-[36px] min-h-[36px] -ml-1.5 flex items-center justify-center rounded-full text-slate-400 dark:text-[#6C7789] hover:text-slate-700 dark:hover:text-[#CBD2DC] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer shrink-0"
                  >
                    {seg.selected ? (
                      <CheckSquare className="w-4 h-4 text-accent-solid" aria-hidden="true" />
                    ) : (
                      <Square className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={seg.title}
                        onChange={(e) => onRenameSegment(seg.id, e.target.value)}
                        onFocus={() => onSelectSegment(seg)}
                        aria-label={`Rename clip ${seg.index}`}
                        className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-slate-900 dark:text-[#F1F3F5] focus:outline-none focus:bg-white/60 dark:focus:bg-white/[0.08] rounded-full px-2 -ml-2 transition-colors"
                      />

                      {seg.status === 'saved' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#1F8A5B]/15 text-[11px] font-semibold text-[#176844] dark:text-[#5DD39E] shrink-0">
                          <Check className="w-3 h-3" aria-hidden="true" />
                          <span>Saved</span>
                        </span>
                      )}
                      {seg.status === 'queued' && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-500/12 text-[11px] font-medium text-slate-600 dark:text-[#A4AEBD] shrink-0">
                          Queued
                        </span>
                      )}
                      {seg.status === 'error' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/15 text-[11px] font-semibold text-red-600 dark:text-red-400 shrink-0">
                          <AlertCircle className="w-3 h-3" aria-hidden="true" />
                          <span>Failed</span>
                        </span>
                      )}
                    </div>

                    {/* Clean unboxed timecode metadata */}
                    <p className="mt-0.5 font-mono-num text-xs text-slate-600 dark:text-[#98A1B0]">
                      {formatTimecode(seg.start)} – {formatTimecode(seg.end)} · {formatDurationCompact(dur)} ·{' '}
                      {seg.exportedBytes != null
                        ? formatFileSize(seg.exportedBytes)
                        : `~${formatFileSize(estBytes)}`}
                    </p>

                    {seg.note && !isEditing && (
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-[#8E98A8] truncate">
                        {seg.note}
                      </p>
                    )}

                    {seg.status === 'error' && seg.errorMessage && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400 leading-snug">
                        {seg.errorMessage}
                      </p>
                    )}

                    {/* Progress bar when actively exporting */}
                    {seg.status === 'exporting' && (
                      <div className="mt-2 space-y-1">
                        <div className="h-2 w-full rounded-full glass-track overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-200 ease-out"
                            style={{
                              width: `${Math.max(4, Math.round(seg.progress * 100))}%`,
                              background: 'linear-gradient(90deg, var(--accent-top), var(--accent-bot))',
                            }}
                          />
                        </div>
                        <p className="font-mono-num text-[11px] text-slate-500 dark:text-[#98A1B0]">
                          Copying original packets... {Math.round(seg.progress * 100)}%
                        </p>
                      </div>
                    )}

                    {/* Row Actions — compact single-line frosted pill layout */}
                    <div className="mt-2.5 flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
                        <button
                          type="button"
                          onClick={() => onPreviewSegment(seg)}
                          aria-label={`Preview ${seg.title}`}
                          className="press-smooth inline-flex items-center gap-1 h-8 px-2 sm:px-2.5 rounded-full text-xs font-medium text-slate-700 dark:text-[#D1D7E0] hover:bg-white/70 dark:hover:bg-white/[0.1] whitespace-nowrap cursor-pointer"
                        >
                          <Play className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>Play</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditor(seg)}
                          aria-label={`Adjust time range for ${seg.title}`}
                          aria-expanded={isEditing}
                          className={`press-smooth inline-flex items-center gap-1 h-8 px-2 sm:px-2.5 rounded-full text-xs font-medium whitespace-nowrap cursor-pointer ${
                            isEditing
                              ? 'bg-slate-900/10 dark:bg-white/[0.14] text-slate-950 dark:text-white'
                              : 'text-slate-700 dark:text-[#D1D7E0] hover:bg-white/70 dark:hover:bg-white/[0.1]'
                          }`}
                        >
                          <SlidersHorizontal className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>Trim</span>
                        </button>

                        {idx < segments.length - 1 && (
                          <button
                            type="button"
                            onClick={() => onMergeNext(seg.id)}
                            aria-label={`Merge ${seg.title} with next clip`}
                            title="Merge with next"
                            className="press-smooth inline-flex items-center gap-1 h-8 px-2 sm:px-2.5 rounded-full text-xs font-medium text-slate-700 dark:text-[#D1D7E0] hover:bg-white/70 dark:hover:bg-white/[0.1] whitespace-nowrap cursor-pointer"
                          >
                            <GitMerge className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span className="hidden sm:inline">Merge</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onDeleteSegment(seg.id)}
                          aria-label={`Delete ${seg.title}`}
                          className="press-smooth inline-flex items-center justify-center w-8 h-8 rounded-full text-slate-500 hover:text-red-600 dark:text-[#848E9E] dark:hover:text-red-400 hover:bg-red-500/12 shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {canShare && seg.status === 'saved' && (
                          <button
                            type="button"
                            onClick={() => onShareSegment(seg)}
                            aria-label={`Share ${seg.title}`}
                            title="Share clip"
                            className="glass-pill-btn inline-flex items-center justify-center w-8 h-8 rounded-full text-slate-700 dark:text-[#E7E9ED] cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}

                        {seg.status === 'exporting' ? (
                          <button
                            type="button"
                            onClick={onCancelCurrentExport}
                            className="glass-pill-btn inline-flex items-center gap-1 h-8 px-3.5 rounded-full text-xs font-semibold text-slate-700 dark:text-[#E7E9ED] whitespace-nowrap cursor-pointer"
                          >
                            <X className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>Cancel</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={anyExporting}
                            onClick={() => onExportSingle(seg)}
                            aria-label={`Export ${seg.title} losslessly`}
                            className={`inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap disabled:opacity-40 cursor-pointer ${
                              seg.status === 'saved'
                                ? 'press-smooth bg-[#1F8A5B]/16 border border-[#1F8A5B]/30 text-[#176844] dark:text-[#5DD39E] hover:bg-[#1F8A5B]/24'
                                : 'glass-ink-pill'
                            }`}
                          >
                            <Download className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>
                              {seg.status === 'saved'
                                ? 'Save again'
                                : seg.status === 'error'
                                  ? 'Retry'
                                  : 'Export'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inline glass trim & note editor */}
                    {isEditing && (
                      <div className="animate-view-enter mt-3 pt-3 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2.5">
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label htmlFor={`start-${seg.id}`} className="block text-[11px] font-medium text-slate-500 dark:text-[#98A1B0] mb-1 pl-1">
                              Start time
                            </label>
                            <input
                              id={`start-${seg.id}`}
                              type="text"
                              value={startDraft}
                              onChange={(e) => setStartDraft(e.target.value)}
                              className="glass-input w-full h-9 px-3 rounded-full font-mono-num text-xs text-slate-900 dark:text-[#F1F3F5]"
                            />
                            <button
                              type="button"
                              onClick={() => setStartDraft(formatTimecode(currentTime))}
                              className="mt-1 pl-1 text-[11px] font-medium text-accent hover:underline cursor-pointer"
                            >
                              Use playhead ({formatTimecode(currentTime)})
                            </button>
                          </div>
                          <div>
                            <label htmlFor={`end-${seg.id}`} className="block text-[11px] font-medium text-slate-500 dark:text-[#98A1B0] mb-1 pl-1">
                              End time
                            </label>
                            <input
                              id={`end-${seg.id}`}
                              type="text"
                              value={endDraft}
                              onChange={(e) => setEndDraft(e.target.value)}
                              className="glass-input w-full h-9 px-3 rounded-full font-mono-num text-xs text-slate-900 dark:text-[#F1F3F5]"
                            />
                            <button
                              type="button"
                              onClick={() => setEndDraft(formatTimecode(currentTime))}
                              className="mt-1 pl-1 text-[11px] font-medium text-accent hover:underline cursor-pointer"
                            >
                              Use playhead ({formatTimecode(currentTime)})
                            </button>
                          </div>
                        </div>

                        <div>
                          <label htmlFor={`note-${seg.id}`} className="block text-[11px] font-medium text-slate-500 dark:text-[#98A1B0] mb-1 pl-1">
                            Chapter note (optional)
                          </label>
                          <input
                            id={`note-${seg.id}`}
                            type="text"
                            maxLength={400}
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            placeholder="Included in Chapters & CSV export"
                            className="glass-input w-full h-9 px-3.5 rounded-full text-xs text-slate-900 dark:text-[#F1F3F5] placeholder:text-slate-400 dark:placeholder:text-[#6B7586]"
                          />
                        </div>

                        {boundsError && (
                          <p className="text-xs text-red-600 dark:text-red-400 px-1" role="alert">
                            {boundsError}
                          </p>
                        )}

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => commitBounds(seg)}
                            className="glass-accent-pill h-9 px-4 rounded-full text-white text-xs font-semibold cursor-pointer"
                          >
                            Apply trim
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setBoundsError(null);
                            }}
                            className="press-smooth h-9 px-3.5 rounded-full text-xs font-medium text-slate-600 dark:text-[#98A1B0] hover:bg-white/60 dark:hover:bg-white/[0.08] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
