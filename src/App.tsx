import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  FolderSync,
  ListVideo,
  Scissors,
  Settings,
  X,
} from 'lucide-react';
import type {
  ClipSegment,
  ExportSettings,
  MediaMetadata,
  SaveDestination,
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
  clearAllLocalData,
  DEFAULT_EXPORT_SETTINGS,
  loadDraftByFingerprint,
  loadExportSettings,
  saveExportSettings,
  saveProjectDraft,
} from './utils/storage';
import {
  buildChaptersText,
  buildCsvCueSheet,
  buildProjectPlanJson,
  buildSafeExportName,
  canShareFile,
  copyTextSafely,
  parseImportedProjectPlan,
  shareExportedFile,
} from './utils/exportTools';
import {
  getActiveFolderName,
  pickCustomSaveFolder,
  saveExportedClip,
} from './utils/saveDestinations';
import { stripUnsafeChars, validateMediaFile } from './utils/security';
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
import { ShortcutsModal } from './components/ShortcutsModal';

const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const MAX_SHARE_CACHE_BYTES = 120 * 1024 * 1024; // 120 MB safe cap for in-memory share blob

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
  const [isLoopingClip, setIsLoopingClip] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);

  const [isBatchExporting, setIsBatchExporting] = useState(false);
  const [batchLabel, setBatchLabel] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [showLargeFileNotice, setShowLargeFileNotice] = useState(true);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [shareableSegmentId, setShareableSegmentId] = useState<string | null>(null);
  const [pickedFolderName, setPickedFolderName] = useState<string | null>(null);

  const mediaRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewStopAtRef = useRef<number | null>(null);
  const cancelCurrentExportRef = useRef<(() => Promise<void>) | null>(null);
  const stopBatchRef = useRef(false);
  const kfAbortRef = useRef<AbortController | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastSavedClipRef = useRef<{ id: string; blob: Blob; filename: string; mimeType: string } | null>(null);

  const wakeLock = useWakeLock();

  useEffect(() => {
    getActiveFolderName().then((name) => {
      if (name) setPickedFolderName(name);
    });
  }, []);

  // Sync theme mode, OS accent palette, and mobile browser status bar color
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.dataset.palette = settings.palette;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', settings.theme === 'dark' ? '#080A0E' : '#EEF1F6');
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
      lastSavedClipRef.current = null;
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
      const check = validateMediaFile(file);
      if (!check.ok) {
        setLoadError(check.reason);
        return;
      }

      if (isBatchExporting) {
        stopBatchRef.current = true;
        await cancelCurrentExportRef.current?.();
      }

      kfAbortRef.current?.abort();
      setIsLoadingFile(true);
      setLoadError(null);
      setShowLargeFileNotice(true);
      setIsPlaying(false);
      setIsLoopingClip(false);
      setShareableSegmentId(null);
      lastSavedClipRef.current = null;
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
    async (
      seg: ClipSegment,
      totalCount: number,
      options: { usedFilenames?: Set<string>; isBatch?: boolean } = {}
    ): Promise<{ ok: boolean; byteSize: number; elapsedMs: number; filename: string; locationLabel: string } | null> => {
      if (!sourceFile || !metadata) return null;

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
            usedFilenames: options.usedFilenames,
          }
        );

        const outcome = await saveExportedClip({
          blob: result.blob,
          filename: result.filename,
          mimeType: result.mimeType,
          destination: settings.saveDestination,
          isBatch: options.isBatch,
        });

        if (!outcome.saved) {
          setSegments((prev) =>
            prev.map((s) => (s.id === seg.id ? { ...s, status: 'idle', progress: 0 } : s))
          );
          if (outcome.message) showToast(outcome.message);
          return null;
        }

        if (result.byteSize <= MAX_SHARE_CACHE_BYTES && canShareFile(result.blob, result.filename, result.mimeType)) {
          lastSavedClipRef.current = {
            id: seg.id,
            blob: result.blob,
            filename: result.filename,
            mimeType: result.mimeType,
          };
          setShareableSegmentId(seg.id);
        } else if (lastSavedClipRef.current?.id === seg.id) {
          lastSavedClipRef.current = null;
          setShareableSegmentId(null);
        }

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
        return {
          ok: true,
          byteSize: result.byteSize,
          elapsedMs: result.elapsedMs,
          filename: result.filename,
          locationLabel: outcome.locationLabel,
        };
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
        return null;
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
        const res = await exportOneSegment(seg, segments.length, { isBatch: false });
        if (res?.ok) {
          showToast(`Saved ${seg.title} (${formatFileSize(res.byteSize)}) → ${res.locationLabel}`);
        }
      } finally {
        if (settings.keepAwake) await wakeLock.release();
      }
    },
    [exportOneSegment, segments.length, settings.keepAwake, wakeLock, showToast]
  );

  const handleShareSegment = useCallback(
    async (seg: ClipSegment) => {
      const cached = lastSavedClipRef.current;
      if (!cached || cached.id !== seg.id) {
        showToast('Export this clip again to share it directly.');
        return;
      }
      const shared = await shareExportedFile(cached.blob, cached.filename, cached.mimeType);
      if (shared) {
        showToast(`Shared ${seg.title}.`);
      }
    },
    [showToast]
  );

  const handlePickFolder = useCallback(async () => {
    const res = await pickCustomSaveFolder();
    if (res.ok && res.name) {
      setPickedFolderName(res.name);
      updateSettings({ saveDestination: 'choose' });
      showToast(`Saving clips to "${res.name}".`);
    } else if (res.message) {
      showToast(res.message);
    }
  }, [updateSettings, showToast]);

  const handleChangeSaveDestination = useCallback(
    async (dest: SaveDestination) => {
      updateSettings({ saveDestination: dest });
      if (dest === 'choose' && !pickedFolderName) {
        await handlePickFolder();
      }
    },
    [updateSettings, pickedFolderName, handlePickFolder]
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

    const usedFilenames = new Set<string>();
    let saved = 0;
    let totalBytes = 0;
    let lastLocation = '';
    try {
      for (let i = 0; i < queue.length; i++) {
        if (stopBatchRef.current) break;
        const target = queue[i];
        setBatchLabel(`Exporting ${i + 1} of ${queue.length}: ${target.title}`);
        const res = await exportOneSegment(target, segments.length, {
          usedFilenames,
          isBatch: true,
        });
        if (res?.ok) {
          saved++;
          totalBytes += res.byteSize;
          lastLocation = res.locationLabel;
        }

        // Pause gently between downloads so Android Chrome doesn't throttle or drop files
        if (i < queue.length - 1 && !stopBatchRef.current && settings.batchDelayMs > 0) {
          await new Promise((r) => setTimeout(r, settings.batchDelayMs));
        }
      }

      if (stopBatchRef.current) {
        setSegments((prev) =>
          prev.map((s) => (s.status === 'queued' ? { ...s, status: 'idle', progress: 0 } : s))
        );
        showToast(`Stopped batch. Saved ${saved} of ${queue.length}.`);
      } else {
        const destSuffix = lastLocation ? ` → ${lastLocation}` : '';
        showToast(`Saved ${saved} clip${saved === 1 ? '' : 's'} (${formatFileSize(totalBytes)})${destSuffix}`);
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

  const handleCopyChapters = useCallback(async () => {
    if (!metadata || segments.length === 0) return;
    const text = buildChaptersText(segments, metadata.duration);
    const ok = await copyTextSafely(text);
    showToast(ok ? `Copied ${segments.length} chapter timestamps.` : 'Could not copy chapters to clipboard.');
  }, [metadata, segments, showToast]);

  const handleDownloadCsv = useCallback(() => {
    if (!metadata || segments.length === 0) return;
    const csv = buildCsvCueSheet(segments);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    triggerDeviceDownload(blob, buildSafeExportName(metadata.baseName, 'cue_sheet', '.csv'));
    showToast('Downloaded CSV cue sheet.');
  }, [metadata, segments, showToast]);

  const handleExportPlan = useCallback(() => {
    if (!metadata || segments.length === 0) return;
    const json = buildProjectPlanJson(metadata, segments);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    triggerDeviceDownload(blob, buildSafeExportName(metadata.baseName, 'clipdeck_plan', '.json'));
    showToast('Saved portable cut plan (.json).');
  }, [metadata, segments, showToast]);

  const handleImportPlan = useCallback(
    async (file: File) => {
      if (!metadata) return;
      try {
        const prev = segments;
        const { segments: imported, warning } = await parseImportedProjectPlan(file, metadata.duration);
        setSegments(imported);
        setActiveSegmentId(imported[0]?.id ?? null);
        showToast(
          warning
            ? `Loaded ${imported.length} clips. ${warning}`
            : `Loaded ${imported.length} clips from plan.`,
          prev
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to import project plan.');
      }
    },
    [metadata, segments, showToast]
  );

  const handleClearLocalData = useCallback(() => {
    clearAllLocalData();
    setSettings({ ...DEFAULT_EXPORT_SETTINGS });
    showToast('Cleared all local drafts and reset settings.');
  }, [showToast]);

  // Pro desktop keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === '?' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setShowShortcuts((open) => !open);
        return;
      }
      if (e.key === 'Escape' && showShortcuts) {
        setShowShortcuts(false);
        return;
      }
      if (!metadata) return;

      const key = e.key.toLowerCase();
      if (e.code === 'Space' || key === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekTo(currentTime - (e.shiftKey ? 15 : 5));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekTo(currentTime + (e.shiftKey ? 15 : 5));
      } else if (key === 'j' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        seekTo(currentTime - 10);
      } else if (key === 'l' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        seekTo(currentTime + 10);
      } else if (key === 's' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if (key === 'i' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        handleSetInPoint();
      } else if (key === 'o' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        handleSetOutPoint();
      } else if (key === 'r' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setIsLoopingClip((v) => !v);
      } else if (key === 'm' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setIsMuted((m) => !m);
      } else if (e.key === '[' && segments.length > 0) {
        e.preventDefault();
        const idx = Math.max(0, segments.findIndex((s) => s.id === activeSegmentId) - 1);
        setActiveSegmentId(segments[idx].id);
        seekTo(segments[idx].start);
      } else if (e.key === ']' && segments.length > 0) {
        e.preventDefault();
        const cur = segments.findIndex((s) => s.id === activeSegmentId);
        const idx = Math.min(segments.length - 1, cur < 0 ? 0 : cur + 1);
        setActiveSegmentId(segments[idx].id);
        seekTo(segments[idx].start);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    metadata,
    showShortcuts,
    togglePlay,
    seekTo,
    currentTime,
    handleSplitAtPlayhead,
    handleSetInPoint,
    handleSetOutPoint,
    segments,
    activeSegmentId,
  ]);

  const handleDeleteSegment = useCallback(
    (id: string) => {
      const prev = segments;
      const next = reindexSegments(prev.filter((s) => s.id !== id));
      setSegments(next);
      if (activeSegmentId === id) setActiveSegmentId(next[0]?.id ?? null);
      if (shareableSegmentId === id) {
        lastSavedClipRef.current = null;
        setShareableSegmentId(null);
      }
      showToast('Clip removed.', prev);
    },
    [segments, activeSegmentId, shareableSegmentId, showToast]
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

  const handleSelectUnsaved = useCallback(() => {
    setSegments((prev) => prev.map((s) => ({ ...s, selected: s.status !== 'saved' })));
    showToast('Selected only unsaved clips.');
  }, [showToast]);

  const handleUpdateNote = useCallback((id: string, note: string) => {
    const clean = stripUnsafeChars(note, 400);
    setSegments((prev) => prev.map((s) => (s.id === id ? { ...s, note: clean } : s)));
  }, []);

  const handleMediaTimeUpdate = () => {
    const el = mediaRef.current;
    if (!el) return;
    const t = el.currentTime;
    setCurrentTime(t);

    if (isLoopingClip && activeSegmentId) {
      const active = segments.find((s) => s.id === activeSegmentId);
      if (active && t >= active.end - 0.05) {
        el.currentTime = active.start;
        setCurrentTime(active.start);
        return;
      }
    }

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

  const mobileTabIndex = activeTab === 'cut' ? 0 : activeTab === 'clips' ? 1 : 2;
  const viewKey = activeTab === 'settings' ? 'settings' : !metadata || !mediaUrl ? 'empty' : 'studio';

  return (
    <div className="relative min-h-screen flex flex-col bg-[var(--canvas-bg)] text-slate-900 dark:text-[#F1F3F5] overflow-x-clip">
      {/* Subtle ambient refractive lighting behind floating glass chrome */}
      <div className="ambient-canvas" aria-hidden="true" />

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

      {/* Floating Liquid Glass Pill Header Hotbar */}
      <div className="sticky top-0 z-30 pt-[max(env(safe-area-inset-top,0px),10px)] px-3 sm:px-5 lg:px-8 pointer-events-none">
        <header className="pointer-events-auto mx-auto w-full max-w-6xl h-[54px] sm:h-[58px] rounded-full glass-hotbar px-2 sm:px-3.5 flex items-center justify-between gap-1.5 sm:gap-3">
          {/* Zone 1: Brand Pill Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('cut')}
            className="press-smooth inline-flex items-center gap-2 pl-2 pr-2 sm:pl-2.5 sm:pr-3 h-9 sm:h-10 rounded-full hover:bg-black/[0.04] dark:hover:bg-white/[0.07] font-display text-[15px] sm:text-[17px] font-bold tracking-tight text-slate-900 dark:text-[#F1F3F5] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span
              aria-hidden="true"
              className="accent-dot w-2.5 h-2.5 rounded-full shrink-0"
            />
            <span>ClipDeck</span>
          </button>

          {/* Zone 2: Sliding Liquid Glass Nav Pill */}
          <nav
            className={`${metadata ? 'hidden lg:grid' : 'grid'} relative grid-cols-2 items-center p-1 rounded-full glass-track text-xs sm:text-[13px] font-medium shrink-0`}
            aria-label="Workspace navigation"
          >
            <span
              aria-hidden="true"
              className="glass-active-pill pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full"
              style={{
                transform: `translate3d(${activeTab === 'settings' ? '100%' : '0%'}, 0, 0)`,
              }}
            />
            <button
              type="button"
              onClick={() => setActiveTab('cut')}
              className={`relative z-10 min-w-[66px] sm:min-w-[88px] h-8 px-2.5 sm:px-3.5 rounded-full whitespace-nowrap transition-colors duration-200 cursor-pointer ${
                activeTab !== 'settings'
                  ? 'text-slate-950 dark:text-white font-semibold'
                  : 'text-slate-600 dark:text-[#9AA3B2] hover:text-slate-900 dark:hover:text-[#E7E9ED]'
              }`}
            >
              Studio
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`relative z-10 min-w-[66px] sm:min-w-[88px] h-8 px-2.5 sm:px-3.5 rounded-full whitespace-nowrap transition-colors duration-200 cursor-pointer ${
                activeTab === 'settings'
                  ? 'text-slate-950 dark:text-white font-semibold'
                  : 'text-slate-600 dark:text-[#9AA3B2] hover:text-slate-900 dark:hover:text-[#E7E9ED]'
              }`}
            >
              Settings
            </button>
          </nav>

          {/* Zone 3: Secondary Change File Pill (when loaded) or Compact Install Pill */}
          <div className="flex items-center gap-1.5 shrink-0 pr-0.5">
            {metadata ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Replace current video or audio file"
                aria-label="Replace current file"
                className="glass-pill-btn inline-flex items-center gap-1.5 h-9 px-3 sm:h-10 sm:px-4 rounded-full text-xs font-semibold text-slate-800 dark:text-[#E7E9ED] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FolderSync className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Replace</span>
              </button>
            ) : (
              <PWAInstallButton variant="header" />
            )}
          </div>
        </header>
      </div>

      {/* Main Content */}
      <div className={`relative z-10 flex-1 ${metadata ? 'pb-28 lg:pb-10' : 'pb-10'}`}>
        <div key={viewKey} className="animate-view-enter">
        {activeTab === 'settings' ? (
          <main className="px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            <SettingsPanel
              settings={settings}
              metadata={metadata}
              pickedFolderName={pickedFolderName}
              onUpdateSettings={updateSettings}
              onPickFolder={handlePickFolder}
              onClearLocalData={handleClearLocalData}
              onOpenShortcuts={() => setShowShortcuts(true)}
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
          <main className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5">
            {/* Large file stability banner for mobile browsers */}
            {metadata.isLargeFile && showLargeFileNotice && (
              <div
                role="status"
                className="rounded-3xl border border-amber-500/30 bg-amber-500/12 backdrop-blur-xl px-4 py-3 flex items-start justify-between gap-3 text-xs text-amber-900 dark:text-amber-200 shadow-sm"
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
                  className="press-smooth p-1.5 rounded-full hover:bg-amber-500/15 shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Responsive 2-column desktop studio / tabbed mobile layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
              {/* Left Column: Stage + Timeline + Split Controls */}
              <div
                className={`lg:col-span-7 space-y-5 ${
                  activeTab === 'clips' ? 'hidden lg:block' : 'block animate-view-enter'
                }`}
              >
                <MediaStage
                  mediaUrl={mediaUrl}
                  metadata={metadata}
                  mediaRef={mediaRef}
                  isPlaying={isPlaying}
                  isMuted={isMuted}
                  isLoopingClip={isLoopingClip}
                  currentTime={currentTime}
                  playbackRate={playbackRate}
                  canSplitAtPlayhead={canSplitAtPlayhead}
                  onTogglePlay={togglePlay}
                  onSeekRelative={(d) => seekTo(currentTime + d)}
                  onToggleMute={() => setIsMuted((m) => !m)}
                  onToggleLoop={() => setIsLoopingClip((v) => !v)}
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
                  activeTab === 'cut' ? 'hidden lg:block' : 'block animate-view-enter'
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
                  shareableSegmentId={shareableSegmentId}
                  pickedFolderName={pickedFolderName}
                  onSelectSegment={(seg) => setActiveSegmentId(seg.id)}
                  onPreviewSegment={handlePreviewSegment}
                  onToggleSelect={(id) =>
                    setSegments((prev) =>
                      prev.map((s) => (s.id === id ? { ...s, selected: !s.selected } : s))
                    )
                  }
                  onToggleSelectAll={handleToggleSelectAll}
                  onSelectUnsaved={handleSelectUnsaved}
                  onRenameSegment={(id, title) =>
                    setSegments((prev) => prev.map((s) => (s.id === id ? { ...s, title } : s)))
                  }
                  onUpdateNote={handleUpdateNote}
                  onUpdateBounds={(id, start, end) =>
                    setSegments((prev) =>
                      updateSegmentBounds(prev, id, start, end, metadata.duration)
                    )
                  }
                  onMergeNext={handleMergeNext}
                  onDeleteSegment={handleDeleteSegment}
                  onExportSingle={handleExportSingle}
                  onShareSegment={handleShareSegment}
                  onCancelCurrentExport={() => {
                    cancelCurrentExportRef.current?.();
                  }}
                  onExportBatch={handleExportBatch}
                  onStopBatch={handleStopBatch}
                  onCopyChapters={handleCopyChapters}
                  onDownloadCsv={handleDownloadCsv}
                  onExportPlan={handleExportPlan}
                  onImportPlan={handleImportPlan}
                  onChangeSaveDestination={handleChangeSaveDestination}
                  onPickFolder={handlePickFolder}
                />
              </div>
            </div>

            <OwnerSignature variant="footer" />
          </main>
        )}
        </div>
      </div>

      {/* Floating Liquid Glass Pill Mobile Bottom Dock */}
      {metadata && (
        <div className="lg:hidden fixed bottom-[max(env(safe-area-inset-bottom,0px),12px)] left-4 right-4 z-30 flex justify-center pointer-events-none">
          <nav
            aria-label="Mobile navigation"
            className="pointer-events-auto relative w-full max-w-[360px] h-[60px] p-1.5 rounded-full glass-hotbar grid grid-cols-3 items-center"
          >
            <span
              aria-hidden="true"
              className="glass-active-pill pointer-events-none absolute top-1.5 bottom-1.5 left-1.5 w-[calc((100%-12px)/3)] rounded-full"
              style={{
                transform: `translate3d(${mobileTabIndex * 100}%, 0, 0)`,
              }}
            />

            <button
              type="button"
              onClick={() => setActiveTab('cut')}
              className={`relative z-10 press-smooth flex flex-col items-center justify-center h-full rounded-full transition-colors duration-200 cursor-pointer ${
                activeTab === 'cut'
                  ? 'text-accent'
                  : 'text-slate-600 dark:text-[#98A1B0]'
              }`}
            >
              <Scissors className="w-[18px] h-[18px]" aria-hidden="true" />
              <span className="text-[11px] font-semibold mt-0.5 leading-none">Cut</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('clips')}
              className={`relative z-10 press-smooth flex flex-col items-center justify-center h-full rounded-full transition-colors duration-200 cursor-pointer ${
                activeTab === 'clips'
                  ? 'text-accent'
                  : 'text-slate-600 dark:text-[#98A1B0]'
              }`}
            >
              <ListVideo className="w-[18px] h-[18px]" aria-hidden="true" />
              <span className="text-[11px] font-semibold mt-0.5 leading-none">
                Clips ({segments.length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`relative z-10 press-smooth flex flex-col items-center justify-center h-full rounded-full transition-colors duration-200 cursor-pointer ${
                activeTab === 'settings'
                  ? 'text-accent'
                  : 'text-slate-600 dark:text-[#98A1B0]'
              }`}
            >
              <Settings className="w-[18px] h-[18px]" aria-hidden="true" />
              <span className="text-[11px] font-semibold mt-0.5 leading-none">Settings</span>
            </button>
          </nav>
        </div>
      )}

      {/* Bulletproof centered liquid glass feedback toast pill with Undo */}
      {toast && (
        <div className="fixed inset-x-4 bottom-[86px] lg:bottom-6 z-50 flex justify-center pointer-events-none">
          <div
            role="status"
            className="pointer-events-auto animate-toast-in glass-hotbar max-w-full inline-flex items-center gap-2.5 rounded-full text-slate-900 dark:text-[#F1F3F5] pl-4 pr-2.5 py-2 text-xs font-medium"
          >
            <span className="truncate">{toast.message}</span>
            {toast.undoSegments && (
              <button
                type="button"
                onClick={() => {
                  setSegments(toast.undoSegments!);
                  setToast(null);
                }}
                className="glass-accent-pill px-3 py-1 rounded-full text-[11px] font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                Undo
              </button>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="press-smooth p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10 opacity-75 hover:opacity-100 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <ShortcutsModal open={showShortcuts} onClose={() => setShowShortcuts(false)} />
      <OfflineIndicator />
    </div>
  );
}
