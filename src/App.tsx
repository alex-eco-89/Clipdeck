import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  FolderOpen,
  ListVideo,
  Scissors,
  Settings,
  X,
} from 'lucide-react';
import type {
  ClipSegment,
  ExportSettings,
  MediaMetadata,
  SplitMode,
  WorkspaceTab,
} from './types';
import {
  addCustomSegment,
  buildProjectFingerprint,
  generateAutoSegments,
  generateSmartSegments,
  mergeSegmentWithNext,
  reindexSegments,
  splitSegmentAtTime,
  updateSegmentBounds,
} from './utils/segments';
import {
  buildWaveformPeaks,
  exportSegmentLossless,
  inspectMediaFile,
  inspectMediaWithElement,
  scanKeyframeTimestamps,
  triggerDeviceDownload,
} from './utils/mediaEngine';
import { createDemoPodcastFile } from './utils/demoGenerator';
import {
  loadDraftByFingerprint,
  loadExportSettings,
  saveExportSettings,
  saveProjectDraft,
} from './utils/storage';
import { formatFileSize, formatTimecode, stripExtension } from './utils/timecode';
import { useWakeLock } from './hooks/useWakeLock';
import { EmptyWorkspace } from './components/EmptyWorkspace';
import { MediaStage } from './components/MediaStage';
import { TimelineScrubber } from './components/TimelineScrubber';
import { SplitControls } from './components/SplitControls';
import { SegmentList } from './components/SegmentList';
import { SettingsPanel } from './components/SettingsPanel';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OwnerSignature } from './components/OwnerSignature';

const PLAYBACK_SPEEDS = [1, 1.25, 1.5, 2];

interface ToastState {
  message: string;
  undoSegments?: ClipSegment[];
}

export default function App() {
  const [settings, setSettings] = useState<ExportSettings>(() => loadExportSettings());
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('cut');

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<MediaMetadata | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [segments, setSegments] = useState<ClipSegment[]>([]);
  const [activeSegmentId, setActiveSegmentId] = useState<string | null>(null);
  const [keyframes, setKeyframes] = useState<number[]>([]);
  const [waveformPeaks, setWaveformPeaks] = useState<number[]>([]);
  const [isRealAudioWaveform, setIsRealAudioWaveform] = useState(false);

  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);

  const [isBatchExporting, setIsBatchExporting] = useState(false);
  const [batchLabel, setBatchLabel] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [showLargeFileNotice, setShowLargeFileNotice] = useState(true);

  const mediaRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewStopAtRef = useRef<number | null>(null);
  const cancelCurrentExportRef = useRef<(() => Promise<void>) | null>(null);
  const stopBatchRef = useRef(false);
  const kfAbortRef = useRef<AbortController | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const wakeLock = useWakeLock();

  // Sync theme class and mobile browser status bar color
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', settings.theme === 'dark' ? '#0B0D10' : '#F6F7F9');
    }
    saveExportSettings(settings);
  }, [settings]);

  // Clean up object URL on change or unmount
  useEffect(() => {
    return () => {
      if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    };
  }, [mediaUrl]);

  // Abort background keyframe scan on unmount
  useEffect(() => {
    return () => {
      kfAbortRef.current?.abort();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Persist project draft whenever segments change for the current file
  useEffect(() => {
    if (!metadata || metadata.duration <= 0 || segments.length === 0) return;
    const fp = buildProjectFingerprint(metadata.fileName, metadata.fileSize, metadata.duration);
    saveProjectDraft({
      fingerprint: fp,
      fileName: metadata.fileName,
      fileSize: metadata.fileSize,
      duration: metadata.duration,
      segments,
    });
  }, [metadata, segments]);

  const showToast = useCallback((message: string, undoSegments?: ClipSegment[]) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ message, undoSegments });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, undoSegments ? 6500 : 3800);
  }, []);

  const updateSettings = useCallback((patch: Partial<ExportSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleLoadFile = useCallback(
    async (file: File) => {
      if (isBatchExporting) {
        stopBatchRef.current = true;
        await cancelCurrentExportRef.current?.();
      }

      kfAbortRef.current?.abort();
      setIsLoadingFile(true);
      setLoadError(null);
      setShowLargeFileNotice(true);
      setIsPlaying(false);
      previewStopAtRef.current = null;
      setCurrentTime(0);

      const nextUrl = URL.createObjectURL(file);

      try {
        let info: MediaMetadata;
        try {
          info = await inspectMediaFile(file);
        } catch {
          const fallbackDuration = await inspectMediaWithElement(file, nextUrl);
          if (fallbackDuration <= 0) {
            throw new Error(
              'This file could not be read. Try an MP4, MOV, WebM, MKV, M4A, MP3, or WAV file.'
            );
          }
          info = {
            id: `${file.name}_${file.size}_${file.lastModified}`,
            fileName: file.name,
            baseName: stripExtension(file.name),
            fileSize: file.size,
            mimeType: file.type || 'video/mp4',
            formatName: (file.name.split('.').pop() || 'MEDIA').toUpperCase(),
            fileExtension: file.name.includes('.') ? `.${file.name.split('.').pop()!.toLowerCase()}` : '.mp4',
            duration: fallbackDuration,
            hasVideo: file.type.startsWith('video/'),
            hasAudio: true,
            videoCodec: null,
            videoCodecFull: null,
            width: null,
            height: null,
            fps: null,
            fpsIsConstant: null,
            videoBitrate: null,
            audioCodec: null,
            audioSampleRate: null,
            audioChannels: null,
            audioBitrate: null,
            totalBitrate: fallbackDuration > 0 ? Math.round((file.size * 8) / fallbackDuration) : null,
            isLargeFile: file.size >= 1024 * 1024 * 1024,
            rotation: 0,
          };
        }

        if (info.duration <= 0) {
          const elDur = await inspectMediaWithElement(file, nextUrl);
          if (elDur > 0) info.duration = elDur;
        }

        if (info.duration <= 0) {
          throw new Error('Could not determine the duration of this recording.');
        }

        setSourceFile(file);
        setMediaUrl(nextUrl);
        setMetadata(info);
        setActiveTab('cut');
        setKeyframes([]);
        setWaveformPeaks([]);

        // Restore previous draft for this exact file if available
        const fp = buildProjectFingerprint(info.fileName, info.fileSize, info.duration);
        const draft = loadDraftByFingerprint(fp);
        if (draft && draft.segments.length > 0) {
          const restored: ClipSegment[] = draft.segments.map((s) => ({
            ...s,
            status: 'idle',
            progress: 0,
            exportedBytes: null,
            exportedFilename: null,
            actualStart: null,
            actualEnd: null,
            errorMessage: null,
          }));
          setSegments(restored);
          setActiveSegmentId(restored[0].id);
          showToast(`Restored ${restored.length} saved clip${restored.length === 1 ? '' : 's'} from your last session.`);
        } else {
          // Pick a smart initial segment length (15s for very short demo clips, else user's 3-5m default)
          const initialTarget =
            info.duration < 180 ? Math.max(10, Math.round(info.duration / 3)) : settings.defaultDurationSec;
          const generated = generateAutoSegments(info.duration, {
            targetDurationSec: initialTarget,
            overlapSec: settings.overlapSec,
            minTailSec: info.duration < 180 ? 3 : settings.minTailSec,
          });
          setSegments(generated);
          setActiveSegmentId(generated[0]?.id ?? null);
        }

        // Kick off lightweight background waveform & keyframe indexing (never blocks UI)
        buildWaveformPeaks(file, info.duration, {
          barCount: 150,
          lowMemoryMode: settings.lowMemoryMode,
        }).then(({ peaks, isRealAudio }) => {
          setWaveformPeaks(peaks);
          setIsRealAudioWaveform(isRealAudio);
        });

        if (info.hasVideo && settings.snapToKeyframes) {
          const ac = new AbortController();
          kfAbortRef.current = ac;
          scanKeyframeTimestamps(file, { signal: ac.signal }).then((kfs) => {
            if (!ac.signal.aborted && kfs.length > 0) {
              setKeyframes(kfs);
            }
          });
        }
      } catch (err) {
        URL.revokeObjectURL(nextUrl);
        setLoadError(err instanceof Error ? err.message : 'Unable to open this media file.');
      } finally {
        setIsLoadingFile(false);
      }
    },
    [
      isBatchExporting,
      settings.defaultDurationSec,
      settings.lowMemoryMode,
      settings.minTailSec,
      settings.overlapSec,
      settings.snapToKeyframes,
      showToast,
    ]
  );

  const handleLoadDemo = useCallback(async () => {
    setIsLoadingFile(true);
    setLoadError(null);
    try {
      const demoFile = createDemoPodcastFile();
      await handleLoadFile(demoFile);
    } catch {
      setLoadError('Could not initialize the sample podcast.');
      setIsLoadingFile(false);
    }
  }, [handleLoadFile]);

  const seekTo = useCallback((time: number) => {
    const safeMax = metadata?.duration ?? 0;
    const clamped = Math.max(0, Math.min(safeMax, time));
    setCurrentTime(clamped);
    if (mediaRef.current) {
      mediaRef.current.currentTime = clamped;
    }
    previewStopAtRef.current = null;
  }, [metadata]);

  const togglePlay = useCallback(() => {
    const el = mediaRef.current;
    if (!el) return;
    if (el.paused) {
      el.playbackRate = playbackRate;
      el.play().catch(() => {});
    } else {
      previewStopAtRef.current = null;
      el.pause();
    }
  }, [playbackRate]);

  const handlePreviewSegment = useCallback(
    (seg: ClipSegment) => {
      setActiveSegmentId(seg.id);
      const el = mediaRef.current;
      if (!el) return;
      el.currentTime = seg.start;
      setCurrentTime(seg.start);
      previewStopAtRef.current = seg.end;
      el.playbackRate = playbackRate;
      el.play().catch(() => {});
      if (window.innerWidth < 1024) {
        setActiveTab('cut');
      }
    },
    [playbackRate]
  );

  const handleCycleSpeed = useCallback(() => {
    const nextIdx = (PLAYBACK_SPEEDS.indexOf(playbackRate) + 1) % PLAYBACK_SPEEDS.length;
    const next = PLAYBACK_SPEEDS[nextIdx];
    setPlaybackRate(next);
    if (mediaRef.current) {
      mediaRef.current.playbackRate = next;
    }
  }, [playbackRate]);

  const canSplitAtPlayhead = useMemo(() => {
    return segments.some((s) => currentTime > s.start + 1 && currentTime < s.end - 1);
  }, [segments, currentTime]);

  const handleSplitAtPlayhead = useCallback(() => {
    if (!canSplitAtPlayhead) return;
    const prev = segments;
    const next = splitSegmentAtTime(segments, currentTime, 1);
    if (next.length !== segments.length) {
      setSegments(next);
      const containing = next.find((s) => currentTime >= s.start && currentTime <= s.end);
      if (containing) setActiveSegmentId(containing.id);
      showToast(`Split clip at ${formatTimecode(currentTime)}.`, prev);
    }
  }, [canSplitAtPlayhead, segments, currentTime, showToast]);

  const handleSetInPoint = useCallback(() => {
    if (!metadata || !activeSegmentId) return;
    const target = segments.find((s) => s.id === activeSegmentId);
    if (!target) return;
    if (currentTime >= target.end - 0.5) {
      showToast('In point must be before clip end.');
      return;
    }
    setSegments((prev) => updateSegmentBounds(prev, target.id, currentTime, target.end, metadata.duration));
    showToast(`Set start of ${target.title} to ${formatTimecode(currentTime)}.`);
  }, [metadata, activeSegmentId, segments, currentTime, showToast]);

  const handleSetOutPoint = useCallback(() => {
    if (!metadata || !activeSegmentId) return;
    const target = segments.find((s) => s.id === activeSegmentId);
    if (!target) return;
    if (currentTime <= target.start + 0.5) {
      showToast('Out point must be after clip start.');
      return;
    }
    setSegments((prev) => updateSegmentBounds(prev, target.id, target.start, currentTime, metadata.duration));
    showToast(`Set end of ${target.title} to ${formatTimecode(currentTime)}.`);
  }, [metadata, activeSegmentId, segments, currentTime, showToast]);

  const handleApplySplit = useCallback(
    (mode: SplitMode, overrideDurationSec?: number) => {
      if (!metadata) return;
      const prev = segments;
      const activeKfs = settings.snapToKeyframes ? keyframes : [];

      let next: ClipSegment[];
      if (mode === 'smart') {
        const isShort = metadata.duration < 180;
        const minSec = isShort ? Math.min(10, settings.smartMinSec) : settings.smartMinSec;
        const maxSec = isShort
          ? Math.min(Math.max(18, settings.smartMaxSec), Math.ceil(metadata.duration * 0.85))
          : settings.smartMaxSec;
        next = generateSmartSegments(metadata.duration, {
          peaks: waveformPeaks,
          minDurationSec: minSec,
          maxDurationSec: maxSec,
          targetDurationSec: (minSec + maxSec) / 2,
          overlapSec: settings.overlapSec,
          keyframes: activeKfs,
          boundaryPolicy: settings.boundaryPolicy,
        });
      } else {
        const target = overrideDurationSec ?? settings.defaultDurationSec;
        next = generateAutoSegments(metadata.duration, {
          targetDurationSec: target,
          overlapSec: settings.overlapSec,
          minTailSec: metadata.duration < 180 ? 3 : settings.minTailSec,
          keyframes: activeKfs,
          boundaryPolicy: settings.boundaryPolicy,
        });
      }

      setSegments(next);
      setActiveSegmentId(next[0]?.id ?? null);
      showToast(`Created ${next.length} lossless clip${next.length === 1 ? '' : 's'}.`, prev);
    },
    [metadata, segments, settings, keyframes, waveformPeaks, showToast]
  );

  const handleAddCustomClip = useCallback(() => {
    if (!metadata) return;
    const defaultLen = Math.min(
      metadata.duration - currentTime,
      metadata.duration < 180 ? 15 : settings.defaultDurationSec
    );
    const start = defaultLen >= 2 ? currentTime : Math.max(0, metadata.duration - 15);
    const end = Math.min(metadata.duration, start + Math.max(5, defaultLen));
    const next = addCustomSegment(segments, start, end, metadata.duration);
    setSegments(next);
    const newest = next.find((s) => Math.abs(s.start - start) < 0.05 && Math.abs(s.end - end) < 0.05);
    if (newest) setActiveSegmentId(newest.id);
    showToast(`Added clip ${formatTimecode(start)} – ${formatTimecode(end)}.`);
  }, [metadata, currentTime, settings.defaultDurationSec, segments, showToast]);

  const exportOneSegment = useCallback(
    async (seg: ClipSegment, totalCount: number): Promise<boolean> => {
      if (!sourceFile || !metadata) return false;

      setSegments((prev) =>
        prev.map((s) =>
          s.id === seg.id ? { ...s, status: 'exporting', progress: 0.02, errorMessage: null } : s
        )
      );

      try {
        const result = await exportSegmentLossless(
          sourceFile,
          seg,
          metadata,
          totalCount,
          settings,
          {
            onProgress: (progress) => {
              setSegments((prev) =>
                prev.map((s) => (s.id === seg.id ? { ...s, progress } : s))
              );
            },
            onConversionReady: (cancelFn) => {
              cancelCurrentExportRef.current = cancelFn;
            },
          }
        );

        triggerDeviceDownload(result.blob, result.filename);

        setSegments((prev) =>
          prev.map((s) =>
            s.id === seg.id
              ? {
                  ...s,
                  status: 'saved',
                  progress: 1,
                  exportedBytes: result.byteSize,
                  exportedFilename: result.filename,
                  actualStart: result.actualStart,
                  actualEnd: result.actualEnd,
                  errorMessage: null,
                }
              : s
          )
        );
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Export failed.';
        const wasCanceled = msg.toLowerCase().includes('cancel');
        setSegments((prev) =>
          prev.map((s) =>
            s.id === seg.id
              ? {
                  ...s,
                  status: wasCanceled ? 'idle' : 'error',
                  progress: 0,
                  errorMessage: wasCanceled ? null : msg,
                }
              : s
          )
        );
        if (!wasCanceled) {
          showToast(msg);
        }
        return false;
      } finally {
        cancelCurrentExportRef.current = null;
      }
    },
    [sourceFile, metadata, settings, showToast]
  );

  const handleExportSingle = useCallback(
    async (seg: ClipSegment) => {
      if (settings.keepAwake) await wakeLock.request();
      try {
        const ok = await exportOneSegment(seg, segments.length);
        if (ok) {
          showToast(`Saved ${seg.title} losslessly.`);
        }
      } finally {
        if (settings.keepAwake) await wakeLock.release();
      }
    },
    [exportOneSegment, segments.length, settings.keepAwake, wakeLock, showToast]
  );

  const handleExportBatch = useCallback(async () => {
    const queue = segments.filter((s) => s.selected);
    if (queue.length === 0 || isBatchExporting) return;

    stopBatchRef.current = false;
    setIsBatchExporting(true);
    setBatchLabel(`Preparing ${queue.length} clip${queue.length === 1 ? '' : 's'}...`);

    setSegments((prev) =>
      prev.map((s) => (s.selected ? { ...s, status: 'queued', progress: 0, errorMessage: null } : s))
    );

    if (settings.keepAwake) await wakeLock.request();

    let saved = 0;
    try {
      for (let i = 0; i < queue.length; i++) {
        if (stopBatchRef.current) break;
        const target = queue[i];
        setBatchLabel(`Exporting ${i + 1} of ${queue.length}: ${target.title}`);
        const ok = await exportOneSegment(target, segments.length);
        if (ok) saved++;

        // Pause gently between downloads so Android Chrome doesn't throttle or drop files
        if (i < queue.length - 1 && !stopBatchRef.current && settings.batchDelayMs > 0) {
          await new Promise((res) => setTimeout(res, settings.batchDelayMs));
        }
      }

      if (stopBatchRef.current) {
        setSegments((prev) =>
          prev.map((s) => (s.status === 'queued' ? { ...s, status: 'idle', progress: 0 } : s))
        );
        showToast(`Stopped batch. Saved ${saved} of ${queue.length}.`);
      } else {
        showToast(`Done — saved ${saved} of ${queue.length} lossless clips.`);
      }
    } finally {
      setIsBatchExporting(false);
      setBatchLabel(null);
      if (settings.keepAwake) await wakeLock.release();
    }
  }, [segments, isBatchExporting, settings.keepAwake, settings.batchDelayMs, wakeLock, exportOneSegment, showToast]);

  const handleStopBatch = useCallback(async () => {
    stopBatchRef.current = true;
    await cancelCurrentExportRef.current?.();
  }, []);

  // Desktop keyboard shortcuts (Space, S, Left/Right)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!metadata) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekTo(currentTime - 5);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekTo(currentTime + 5);
      } else if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        handleSplitAtPlayhead();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [metadata, togglePlay, seekTo, currentTime, handleSplitAtPlayhead]);

  const handleDeleteSegment = useCallback(
    (id: string) => {
      const prev = segments;
      const next = reindexSegments(prev.filter((s) => s.id !== id));
      setSegments(next);
      if (activeSegmentId === id) setActiveSegmentId(next[0]?.id ?? null);
      showToast('Clip removed.', prev);
    },
    [segments, activeSegmentId, showToast]
  );

  const handleMergeNext = useCallback(
    (id: string) => {
      const prev = segments;
      const next = mergeSegmentWithNext(prev, id);
      if (next.length !== prev.length) {
        setSegments(next);
        showToast('Merged adjacent clips.', prev);
      }
    },
    [segments, showToast]
  );

  const handleToggleSelectAll = useCallback(() => {
    const allSelected = segments.length > 0 && segments.every((s) => s.selected);
    setSegments((prev) => prev.map((s) => ({ ...s, selected: !allSelected })));
  }, [segments]);

  const handleMediaTimeUpdate = () => {
    const el = mediaRef.current;
    if (!el) return;
    const t = el.currentTime;
    setCurrentTime(t);
    if (previewStopAtRef.current != null && t >= previewStopAtRef.current) {
      el.pause();
      previewStopAtRef.current = null;
    }
  };

  const handleLoadedMetadata = () => {
    const el = mediaRef.current;
    if (!el) return;
    el.playbackRate = playbackRate;
    if (metadata && metadata.duration <= 0 && Number.isFinite(el.duration) && el.duration > 0) {
      setMetadata({ ...metadata, duration: el.duration });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] dark:bg-[#0B0D10] text-slate-900 dark:text-[#F1F3F5]">
      {/* Hidden global file picker for "Open file" header action */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,audio/*,.mp4,.mov,.mkv,.webm,.m4a,.mp3,.wav,.flac,.ogg,.aac,.ts"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleLoadFile(f);
          e.target.value = '';
        }}
        className="sr-only"
        aria-label="Open a different video or audio file"
      />

      {/* Single-Row Top Bar (3-zone contract, <=56px height) */}
      <header className="sticky top-0 z-30 h-[52px] sm:h-[56px] pt-safe border-b border-slate-200 dark:border-[#1E232C] bg-[#F6F7F9]/90 dark:bg-[#0B0D10]/90 backdrop-blur-md">
        <div className="mx-auto h-full w-full max-w-7xl px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('cut')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-[#F1F3F5] whitespace-nowrap shrink-0 cursor-pointer"
          >
            ClipDeck
          </button>

          {/* Zone 2: Clean Text Nav Links */}
          <nav
            className={`${metadata ? 'hidden lg:flex' : 'flex'} items-center gap-4 sm:gap-6 text-sm font-medium`}
            aria-label="Workspace navigation"
          >
            <button
              type="button"
              onClick={() => setActiveTab('cut')}
              className={`hidden sm:inline-block whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer ${
                activeTab !== 'settings'
                  ? 'text-slate-900 dark:text-[#F1F3F5] border-b-2 border-[#E5482E]'
                  : 'text-slate-600 dark:text-[#949BA6] hover:text-slate-900 dark:hover:text-[#F1F3F5]'
              }`}
            >
              Studio
            </button>
            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'settings' ? 'cut' : 'settings')}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer ${
                activeTab === 'settings'
                  ? 'text-slate-900 dark:text-[#F1F3F5] border-b-2 border-[#E5482E]'
                  : 'text-slate-600 dark:text-[#949BA6] hover:text-slate-900 dark:hover:text-[#F1F3F5]'
              }`}
            >
              Settings
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            {metadata ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 min-h-[38px] px-3.5 rounded-lg bg-slate-900 dark:bg-[#F1F3F5] text-white dark:text-[#0B0D10] text-xs font-semibold whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Open file</span>
              </button>
            ) : (
              <PWAInstallButton variant="header" />
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className={`flex-1 ${metadata ? 'pb-20 lg:pb-8' : 'pb-8'}`}>
        {activeTab === 'settings' ? (
          <main className="px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            <SettingsPanel
              settings={settings}
              metadata={metadata}
              onUpdateSettings={updateSettings}
            />
          </main>
        ) : !metadata || !mediaUrl ? (
          <EmptyWorkspace
            onFileSelected={handleLoadFile}
            onLoadDemo={handleLoadDemo}
            isLoading={isLoadingFile}
            errorMessage={loadError}
          />
        ) : (
          <main className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4">
            {/* Large file stability banner for mobile browsers */}
            {metadata.isLargeFile && showLargeFileNotice && (
              <div
                role="status"
                className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex items-start justify-between gap-3 text-xs text-amber-900 dark:text-amber-200"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <p className="leading-relaxed">
                    Large file ({formatFileSize(metadata.fileSize)}). For the best stability on mobile devices, keep <strong>Low-memory safe mode</strong> enabled and export clips one at a time or in small batches.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLargeFileNotice(false)}
                  aria-label="Dismiss large file notice"
                  className="p-1 rounded-md hover:bg-amber-500/15 shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Responsive 2-column desktop studio / tabbed mobile layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
              {/* Left Column: Stage + Timeline + Split Controls */}
              <div
                className={`lg:col-span-7 space-y-4 ${
                  activeTab === 'clips' ? 'hidden lg:block' : 'block'
                }`}
              >
                <MediaStage
                  mediaUrl={mediaUrl}
                  metadata={metadata}
                  mediaRef={mediaRef}
                  isPlaying={isPlaying}
                  isMuted={isMuted}
                  currentTime={currentTime}
                  playbackRate={playbackRate}
                  canSplitAtPlayhead={canSplitAtPlayhead}
                  onTogglePlay={togglePlay}
                  onSeekRelative={(d) => seekTo(currentTime + d)}
                  onToggleMute={() => setIsMuted((m) => !m)}
                  onCycleSpeed={handleCycleSpeed}
                  onSplitAtPlayhead={handleSplitAtPlayhead}
                  onSetInPoint={handleSetInPoint}
                  onSetOutPoint={handleSetOutPoint}
                  onTimeUpdate={handleMediaTimeUpdate}
                  onLoadedMetadata={handleLoadedMetadata}
                  onPlayStateChange={setIsPlaying}
                />

                <TimelineScrubber
                  duration={metadata.duration}
                  currentTime={currentTime}
                  segments={segments}
                  activeSegmentId={activeSegmentId}
                  waveformPeaks={waveformPeaks}
                  isRealAudioWaveform={isRealAudioWaveform}
                  keyframes={keyframes}
                  onSeek={seekTo}
                  onSelectSegment={(seg) => {
                    setActiveSegmentId(seg.id);
                    seekTo(seg.start);
                  }}
                />

                <SplitControls
                  duration={metadata.duration}
                  settings={settings}
                  isRealAudioWaveform={isRealAudioWaveform}
                  onUpdateSettings={updateSettings}
                  onApplySplit={handleApplySplit}
                  onAddCustomClip={handleAddCustomClip}
                />
              </div>

              {/* Right Column: Segment Queue & Lossless Exporter */}
              <div
                className={`lg:col-span-5 ${
                  activeTab === 'cut' ? 'hidden lg:block' : 'block'
                }`}
              >
                <SegmentList
                  segments={segments}
                  metadata={metadata}
                  settings={settings}
                  activeSegmentId={activeSegmentId}
                  currentTime={currentTime}
                  isBatchExporting={isBatchExporting}
                  batchLabel={batchLabel}
                  onSelectSegment={(seg) => setActiveSegmentId(seg.id)}
                  onPreviewSegment={handlePreviewSegment}
                  onToggleSelect={(id) =>
                    setSegments((prev) =>
                      prev.map((s) => (s.id === id ? { ...s, selected: !s.selected } : s))
                    )
                  }
                  onToggleSelectAll={handleToggleSelectAll}
                  onRenameSegment={(id, title) =>
                    setSegments((prev) => prev.map((s) => (s.id === id ? { ...s, title } : s)))
                  }
                  onUpdateBounds={(id, start, end) =>
                    setSegments((prev) =>
                      updateSegmentBounds(prev, id, start, end, metadata.duration)
                    )
                  }
                  onMergeNext={handleMergeNext}
                  onDeleteSegment={handleDeleteSegment}
                  onExportSingle={handleExportSingle}
                  onCancelCurrentExport={() => {
                    cancelCurrentExportRef.current?.();
                  }}
                  onExportBatch={handleExportBatch}
                  onStopBatch={handleStopBatch}
                />
              </div>
            </div>

            <OwnerSignature variant="footer" />
          </main>
        )}
      </div>

      {/* Mobile Bottom Tab Bar (60px — keeps total sticky chrome <= 13.3% of 844px) */}
      {metadata && (
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-[60px] pb-safe bg-[#F6F7F9]/95 dark:bg-[#0B0D10]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#1E232C] grid grid-cols-3 items-center"
        >
          <button
            type="button"
            onClick={() => setActiveTab('cut')}
            className={`flex flex-col items-center justify-center min-h-[44px] cursor-pointer ${
              activeTab === 'cut'
                ? 'text-[#E5482E]'
                : 'text-slate-500 dark:text-[#8E96A4]'
            }`}
          >
            <Scissors className="w-5 h-5" aria-hidden="true" />
            <span className="text-[11px] font-medium mt-0.5 leading-none">Cut</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('clips')}
            className={`flex flex-col items-center justify-center min-h-[44px] cursor-pointer ${
              activeTab === 'clips'
                ? 'text-[#E5482E]'
                : 'text-slate-500 dark:text-[#8E96A4]'
            }`}
          >
            <ListVideo className="w-5 h-5" aria-hidden="true" />
            <span className="text-[11px] font-medium mt-0.5 leading-none">
              Clips ({segments.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`flex flex-col items-center justify-center min-h-[44px] cursor-pointer ${
              activeTab === 'settings'
                ? 'text-[#E5482E]'
                : 'text-slate-500 dark:text-[#8E96A4]'
            }`}
          >
            <Settings className="w-5 h-5" aria-hidden="true" />
            <span className="text-[11px] font-medium mt-0.5 leading-none">Settings</span>
          </button>
        </nav>
      )}

      {/* Non-blocking feedback toast with Undo */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] inline-flex items-center gap-3 rounded-xl bg-slate-900 dark:bg-[#F1F3F5] text-white dark:text-[#0B0D10] px-4 py-2.5 text-xs font-medium shadow-lg"
        >
          <span className="truncate">{toast.message}</span>
          {toast.undoSegments && (
            <button
              type="button"
              onClick={() => {
                setSegments(toast.undoSegments!);
                setToast(null);
              }}
              className="font-semibold text-[#FF8A75] dark:text-[#C93B22] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Undo
            </button>
          )}
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
