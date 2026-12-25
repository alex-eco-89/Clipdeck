import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckSquare,
  Download,
  GitMerge,
  Loader2,
  Play,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { ClipSegment, ExportSettings, MediaMetadata } from '../types';
import { estimateSegmentBytes } from '../utils/segments';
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
  onSelectSegment: (seg: ClipSegment) => void;
  onPreviewSegment: (seg: ClipSegment) => void;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  onRenameSegment: (id: string, title: string) => void;
  onUpdateBounds: (id: string, start: number, end: number) => void;
  onMergeNext: (id: string) => void;
  onDeleteSegment: (id: string) => void;
  onExportSingle: (seg: ClipSegment) => void;
  onCancelCurrentExport: () => void;
  onExportBatch: () => void;
  onStopBatch: () => void;
}

export const SegmentList: React.FC<SegmentListProps> = ({
  segments,
  metadata,
  activeSegmentId,
  currentTime,
  isBatchExporting,
  batchLabel,
  onSelectSegment,
  onPreviewSegment,
  onToggleSelect,
  onToggleSelectAll,
  onRenameSegment,
  onUpdateBounds,
  onMergeNext,
  onDeleteSegment,
  onExportSingle,
  onCancelCurrentExport,
  onExportBatch,
  onStopBatch,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [startDraft, setStartDraft] = useState('');
  const [endDraft, setEndDraft] = useState('');
  const [boundsError, setBoundsError] = useState<string | null>(null);

  const selectedCount = segments.filter((s) => s.selected).length;
  const savedCount = segments.filter((s) => s.status === 'saved').length;
  const allSelected = segments.length > 0 && selectedCount === segments.length;
  const anyExporting = segments.some((s) => s.status === 'exporting');

  const openEditor = (seg: ClipSegment) => {
    if (editingId === seg.id) {
      setEditingId(null);
      setBoundsError(null);
      return;
    }
    setEditingId(seg.id);
    setStartDraft(formatTimecode(seg.start));
    setEndDraft(formatTimecode(seg.end));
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
    setEditingId(null);
    setBoundsError(null);
  };

  return (
    <section
      aria-label="Segments queue"
      className="glass-panel rounded-[28px] flex flex-col overflow-hidden"
    >
      {/* Header Hotbar */}
      <div className="px-4 py-3.5 border-b border-black/[0.06] dark:border-white/[0.07] bg-white/[0.35] dark:bg-white/[0.03] backdrop-blur-xl flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F1F3F5]">
            Clips
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#98A1B0] font-mono-num whitespace-nowrap">
            <span className="sm:hidden">
              {selectedCount}/{segments.length} selected{savedCount > 0 ? ` · ${savedCount} saved` : ''}
            </span>
            <span className="hidden sm:inline">
              {segments.length} total · {selectedCount} selected · {savedCount} saved
            </span>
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
                <CheckSquare className="w-3.5 h-3.5 text-[#E5482E]" aria-hidden="true" />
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

      {/* Batch progress status bar */}
      {isBatchExporting && batchLabel && (
        <div
          role="status"
          className="px-4 py-2.5 bg-[#E5482E]/12 border-b border-[#E5482E]/25 backdrop-blur-md flex items-center gap-2.5 text-xs font-medium text-[#B9351E] dark:text-[#FF8A75]"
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

            return (
              <li
                key={seg.id}
                data-testid="segment-row"
                className={`px-3.5 sm:px-4 py-3 transition-colors duration-200 ${
                  isActive
                    ? 'bg-[#E5482E]/[0.08] dark:bg-[#E5482E]/[0.12]'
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
                      <CheckSquare className="w-4 h-4 text-[#E5482E]" aria-hidden="true" />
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
                            className="h-full rounded-full bg-gradient-to-r from-[#FF6D52] to-[#E5482E] transition-all duration-200 ease-out"
                            style={{ width: `${Math.max(4, Math.round(seg.progress * 100))}%` }}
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

                      <div className="shrink-0">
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

                    {/* Inline glass trim editor */}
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
                              className="mt-1 pl-1 text-[11px] font-medium text-[#C93B22] dark:text-[#FF7B63] hover:underline cursor-pointer"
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
                              className="mt-1 pl-1 text-[11px] font-medium text-[#C93B22] dark:text-[#FF7B63] hover:underline cursor-pointer"
                            >
                              Use playhead ({formatTimecode(currentTime)})
                            </button>
                          </div>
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
