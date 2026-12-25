import {
  ALL_FORMATS,
  AdtsInputFormat,
  AdtsOutputFormat,
  BlobSource,
  BufferTarget,
  Conversion,
  ConversionCanceledError,
  EncodedPacketSink,
  FlacInputFormat,
  FlacOutputFormat,
  Input,
  IsobmffInputFormat,
  MatroskaInputFormat,
  MkvOutputFormat,
  MovOutputFormat,
  Mp3InputFormat,
  Mp3OutputFormat,
  Mp4OutputFormat,
  OggInputFormat,
  OggOutputFormat,
  Output,
  OutputFormat,
  QuickTimeInputFormat,
  WaveInputFormat,
  WavOutputFormat,
  WebMInputFormat,
  WebMOutputFormat,
  type InputFormat,
} from 'mediabunny';
import type {
  ClipSegment,
  ExportResult,
  ExportSettings,
  MediaMetadata,
  OutputContainer,
} from '../types';
import { buildSegmentFilename, ensureUniqueFilename, getExtension, stripExtension } from './timecode';

const LARGE_FILE_THRESHOLD_BYTES = 1024 * 1024 * 1024; // 1 GB warning threshold for mid-range phones

function describeInputFormat(format: InputFormat, fallbackExt: string): { name: string; ext: string } {
  if (format instanceof QuickTimeInputFormat) return { name: 'MOV', ext: '.mov' };
  if (format instanceof IsobmffInputFormat) {
    if (fallbackExt === '.m4a') return { name: 'M4A', ext: '.m4a' };
    if (fallbackExt === '.m4v') return { name: 'M4V', ext: '.m4v' };
    return { name: 'MP4', ext: '.mp4' };
  }
  if (format instanceof WebMInputFormat) return { name: 'WebM', ext: '.webm' };
  if (format instanceof MatroskaInputFormat) return { name: 'MKV', ext: '.mkv' };
  if (format instanceof Mp3InputFormat) return { name: 'MP3', ext: '.mp3' };
  if (format instanceof WaveInputFormat) return { name: 'WAV', ext: '.wav' };
  if (format instanceof FlacInputFormat) return { name: 'FLAC', ext: '.flac' };
  if (format instanceof OggInputFormat) return { name: 'OGG', ext: '.ogg' };
  if (format instanceof AdtsInputFormat) return { name: 'AAC', ext: '.aac' };
  return { name: format.name || 'Media', ext: fallbackExt || '.mp4' };
}

function createOutputFormat(
  target: OutputContainer,
  inputFormat: InputFormat,
  audioOnly: boolean,
  lowMemoryMode: boolean
): { format: OutputFormat; ext: string; mime: string } {
  const fastStart = lowMemoryMode ? false : 'in-memory';

  const resolveOriginal = (): { format: OutputFormat; ext: string; mime: string } => {
    if (inputFormat instanceof QuickTimeInputFormat) {
      return { format: new MovOutputFormat({ fastStart }), ext: '.mov', mime: 'video/quicktime' };
    }
    if (inputFormat instanceof IsobmffInputFormat) {
      if (audioOnly) {
        return { format: new Mp4OutputFormat({ fastStart }), ext: '.m4a', mime: 'audio/mp4' };
      }
      return { format: new Mp4OutputFormat({ fastStart }), ext: '.mp4', mime: 'video/mp4' };
    }
    if (inputFormat instanceof WebMInputFormat) {
      return {
        format: new WebMOutputFormat(),
        ext: '.webm',
        mime: audioOnly ? 'audio/webm' : 'video/webm',
      };
    }
    if (inputFormat instanceof MatroskaInputFormat) {
      return {
        format: new MkvOutputFormat(),
        ext: '.mkv',
        mime: audioOnly ? 'audio/x-matroska' : 'video/x-matroska',
      };
    }
    if (inputFormat instanceof Mp3InputFormat) {
      return { format: new Mp3OutputFormat(), ext: '.mp3', mime: 'audio/mpeg' };
    }
    if (inputFormat instanceof WaveInputFormat) {
      return { format: new WavOutputFormat(), ext: '.wav', mime: 'audio/wav' };
    }
    if (inputFormat instanceof FlacInputFormat) {
      return { format: new FlacOutputFormat(), ext: '.flac', mime: 'audio/flac' };
    }
    if (inputFormat instanceof OggInputFormat) {
      return { format: new OggOutputFormat(), ext: '.ogg', mime: 'audio/ogg' };
    }
    if (inputFormat instanceof AdtsInputFormat) {
      return { format: new AdtsOutputFormat(), ext: '.aac', mime: 'audio/aac' };
    }
    return {
      format: new Mp4OutputFormat({ fastStart }),
      ext: audioOnly ? '.m4a' : '.mp4',
      mime: audioOnly ? 'audio/mp4' : 'video/mp4',
    };
  };

  if (target === 'original') return resolveOriginal();
  switch (target) {
    case 'mp4':
      return { format: new Mp4OutputFormat({ fastStart }), ext: '.mp4', mime: 'video/mp4' };
    case 'mov':
      return { format: new MovOutputFormat({ fastStart }), ext: '.mov', mime: 'video/quicktime' };
    case 'webm':
      return {
        format: new WebMOutputFormat(),
        ext: '.webm',
        mime: audioOnly ? 'audio/webm' : 'video/webm',
      };
    case 'mkv':
      return {
        format: new MkvOutputFormat(),
        ext: '.mkv',
        mime: audioOnly ? 'audio/x-matroska' : 'video/x-matroska',
      };
    case 'm4a':
      return { format: new Mp4OutputFormat({ fastStart }), ext: '.m4a', mime: 'audio/mp4' };
    case 'wav':
      return { format: new WavOutputFormat(), ext: '.wav', mime: 'audio/wav' };
    case 'mp3':
      return { format: new Mp3OutputFormat(), ext: '.mp3', mime: 'audio/mpeg' };
    default:
      return resolveOriginal();
  }
}

export async function inspectMediaFile(file: File): Promise<MediaMetadata> {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });

  try {
    const format = await input.getFormat();
    const fallbackExt = getExtension(file.name);
    const { name: formatName, ext: fileExtension } = describeInputFormat(format, fallbackExt);

    const videoTrack = await input.getPrimaryVideoTrack();
    const audioTrack = await input.getPrimaryAudioTrack();

    let duration = 0;
    try {
      duration = await input.computeDuration();
    } catch {
      const trackDur = videoTrack
        ? await videoTrack.getDurationFromMetadata()
        : audioTrack
          ? await audioTrack.getDurationFromMetadata()
          : 0;
      duration = trackDur ?? 0;
    }

    let videoCodec: string | null = null;
    let videoCodecFull: string | null = null;
    let width: number | null = null;
    let height: number | null = null;
    let fps: number | null = null;
    let fpsIsConstant: boolean | null = null;
    let videoBitrate: number | null = null;
    let rotation = 0;

    if (videoTrack) {
      videoCodec = (await videoTrack.getCodec()) ?? null;
      videoCodecFull = (await videoTrack.getCodecParameterString()) ?? videoCodec;
      width = await videoTrack.getDisplayWidth();
      height = await videoTrack.getDisplayHeight();
      rotation = await videoTrack.getRotation();
      videoBitrate = (await videoTrack.getAverageBitrate()) ?? (await videoTrack.getBitrate());

      try {
        const metrics = await videoTrack.computeFrameRateMetrics({ targetPacketCount: 240 });
        if (metrics.bestGuessFrameRate > 0 && Number.isFinite(metrics.bestGuessFrameRate)) {
          fps = metrics.bestGuessFrameRate;
          fpsIsConstant = metrics.frameRateIsConstant;
        }
      } catch {
        // Leave fps null if packet stats unavailable
      }
    }

    let audioCodec: string | null = null;
    let audioSampleRate: number | null = null;
    let audioChannels: number | null = null;
    let audioBitrate: number | null = null;

    if (audioTrack) {
      audioCodec = (await audioTrack.getCodec()) ?? null;
      audioSampleRate = await audioTrack.getSampleRate();
      audioChannels = await audioTrack.getNumberOfChannels();
      audioBitrate = (await audioTrack.getAverageBitrate()) ?? (await audioTrack.getBitrate());
    }

    const totalBitrate =
      duration > 0 && file.size > 0
        ? Math.round((file.size * 8) / duration)
        : (videoBitrate ?? 0) + (audioBitrate ?? 0) || null;

    return {
      id: `${file.name}_${file.size}_${file.lastModified}`,
      fileName: file.name,
      baseName: stripExtension(file.name),
      fileSize: file.size,
      mimeType: file.type || (videoTrack ? 'video/mp4' : 'audio/mpeg'),
      formatName,
      fileExtension,
      duration: Number.isFinite(duration) && duration > 0 ? duration : 0,
      hasVideo: Boolean(videoTrack),
      hasAudio: Boolean(audioTrack),
      videoCodec,
      videoCodecFull,
      width,
      height,
      fps,
      fpsIsConstant,
      videoBitrate,
      audioCodec,
      audioSampleRate,
      audioChannels,
      audioBitrate,
      totalBitrate,
      isLargeFile: file.size >= LARGE_FILE_THRESHOLD_BYTES,
      rotation,
    };
  } finally {
    input.dispose();
  }
}

/**
 * Fallback metadata read using HTMLMediaElement when a container isn't parsed by Mediabunny.
 */
export async function inspectMediaWithElement(file: File, url: string): Promise<number> {
  return new Promise((resolve) => {
    const el = document.createElement('video');
    el.preload = 'metadata';
    const cleanup = () => {
      el.removeAttribute('src');
      el.load();
    };
    el.onloadedmetadata = () => {
      const d = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
      cleanup();
      resolve(d);
    };
    el.onerror = () => {
      cleanup();
      resolve(0);
    };
    el.src = url;
  });
}

/**
 * Scans ONLY metadata-only keyframe timestamps (zero frame data loaded into RAM!).
 * Safe and fast even on 1–2 hour podcasts on mid-range Android devices.
 */
export async function scanKeyframeTimestamps(
  file: File,
  options: { maxKeyframes?: number; signal?: AbortSignal } = {}
): Promise<number[]> {
  const { maxKeyframes = 2500, signal } = options;
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });

  try {
    const videoTrack = await input.getPrimaryVideoTrack();
    if (!videoTrack) return [];

    const onlyKey = await videoTrack.hasOnlyKeyPackets();
    if (onlyKey) return []; // Every frame is a keyframe (no snap constraint needed)

    const sink = new EncodedPacketSink(videoTrack);
    const keyframes: number[] = [];

    let pkt = await sink.getFirstKeyPacket({ metadataOnly: true });
    while (pkt && keyframes.length < maxKeyframes) {
      if (signal?.aborted) break;
      keyframes.push(pkt.timestamp);
      pkt = await sink.getNextKeyPacket(pkt, { metadataOnly: true });
    }

    return keyframes;
  } catch {
    return [];
  } finally {
    input.dispose();
  }
}

/**
 * Builds normalized waveform amplitude bars for the timeline scrubber.
 * Respects Low-Memory Safe Mode by avoiding full AudioBuffer decode on large files.
 */
export async function buildWaveformPeaks(
  file: File,
  duration: number,
  options: { barCount?: number; lowMemoryMode?: boolean } = {}
): Promise<{ peaks: number[]; isRealAudio: boolean }> {
  const { barCount = 160, lowMemoryMode = true } = options;
  const maxDecodeBytes = lowMemoryMode ? 40 * 1024 * 1024 : 110 * 1024 * 1024;

  // For smaller files (or audio-only files), decode real audio amplitude safely
  if (file.size <= maxDecodeBytes && typeof AudioContext !== 'undefined') {
    let ctx: AudioContext | null = null;
    try {
      const arrayBuf = await file.arrayBuffer();
      ctx = new AudioContext();
      const audioBuf = await ctx.decodeAudioData(arrayBuf.slice(0));
      const ch0 = audioBuf.getChannelData(0);
      const step = Math.max(1, Math.floor(ch0.length / barCount));
      const peaks: number[] = [];
      let maxVal = 0.001;

      for (let i = 0; i < barCount; i++) {
        const start = i * step;
        const end = Math.min(ch0.length, start + step);
        let sumSq = 0;
        // Sample stride for speed on mobile CPUs
        const stride = Math.max(1, Math.floor((end - start) / 256));
        let count = 0;
        for (let j = start; j < end; j += stride) {
          const s = ch0[j];
          sumSq += s * s;
          count++;
        }
        const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
        if (rms > maxVal) maxVal = rms;
        peaks.push(rms);
      }

      return {
        peaks: peaks.map((p) => Number((p / maxVal).toFixed(3))),
        isRealAudio: true,
      };
    } catch {
      // Fall through to lightweight placeholder envelope
    } finally {
      if (ctx) {
        ctx.close().catch(() => {});
      }
    }
  }

  // Fallback for very large video files in Low-Memory Safe Mode:
  // Avoids OOM on mobile devices while still keeping timeline crisp and scannable
  const seed = (file.size % 997) + Math.round(duration);
  const peaks = Array.from({ length: barCount }, (_, i) => {
    const t = i / Math.max(1, barCount - 1);
    const wave =
      0.38 +
      0.26 * Math.sin(t * 28 + seed * 0.13) +
      0.16 * Math.cos(t * 73 + seed * 0.07) +
      0.12 * Math.sin(t * 149 + i * 0.4);
    return Number(Math.min(0.95, Math.max(0.12, wave)).toFixed(3));
  });
  return { peaks, isRealAudio: false };
}

/**
 * Exports a single segment LOSSLESSLY using Mediabunny packet-level stream copy.
 * Zero re-encoding: original resolution, bitrate, codec, and exact FPS are preserved.
 */
export async function exportSegmentLossless(
  file: File,
  segment: ClipSegment,
  metadata: MediaMetadata,
  totalSegments: number,
  settings: ExportSettings,
  callbacks: {
    onProgress?: (progress: number) => void;
    onConversionReady?: (cancelFn: () => Promise<void>) => void;
    usedFilenames?: Set<string>;
  } = {}
): Promise<ExportResult> {
  const startedAt = performance.now();

  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });

  try {
    const inputFormat = await input.getFormat();
    const audioOnly = settings.audioOnly && metadata.hasAudio;
    const { format, ext, mime } = createOutputFormat(
      settings.outputContainer,
      inputFormat,
      audioOnly,
      settings.lowMemoryMode
    );

    const isIsobmffOutput =
      format instanceof Mp4OutputFormat || format instanceof MovOutputFormat;

    const tryInit = async (shiftTolerance: number) => {
      const target = new BufferTarget();
      const output = new Output({ format, target });
      const conversion = await Conversion.init({
        input,
        output,
        tracks: 'primary',
        video: audioOnly ? { discard: true } : {},
        audio: metadata.hasAudio ? {} : { discard: true },
        trim: {
          start: Math.max(0, segment.start),
          end: Math.min(metadata.duration, segment.end),
        },
        copy: {
          mode: 'forced',
          boundaryPolicy: settings.boundaryPolicy,
          shiftTolerance,
        },
        showWarnings: false,
      });
      return { conversion, target };
    };

    // First try strict timeline sync (shiftTolerance: 0, perfect for MP4/MOV with edit lists).
    // If container/codec doesn't support edit lists (e.g. WebM/MKV/audio), allow packet-boundary
    // shifting (keeps 100% lossless quality, exact FPS, and perfect A/V sync!).
    let attempt = await tryInit(isIsobmffOutput ? 0 : Infinity);
    if (!attempt.conversion.isValid && isIsobmffOutput) {
      attempt = await tryInit(Infinity);
    }

    const { conversion, target } = attempt;

    if (!conversion.isValid) {
      const reasons = conversion.discardedTracks
        .map((d) => `${d.track.type}: ${d.reason}`)
        .join(', ');
      throw new Error(
        `Cannot copy streams into ${ext.toUpperCase().replace('.', '')} without re-encoding (${reasons || 'incompatible codec/container'}). Switch Output format to "Keep original".`
      );
    }

    if (callbacks.onConversionReady) {
      callbacks.onConversionReady(() => conversion.cancel());
    }

    conversion.onProgress = (progress) => {
      callbacks.onProgress?.(Math.min(1, Math.max(0, progress)));
    };

    await conversion.execute();

    const buffer = target.buffer;
    if (!buffer || buffer.byteLength === 0) {
      throw new Error('Export produced an empty file.');
    }

    const blob = new Blob([buffer], { type: mime });
    const rawFilename = buildSegmentFilename(settings.filenameTemplate, {
      baseName: metadata.baseName,
      index: segment.index,
      totalCount: totalSegments,
      title: segment.title,
      start: segment.start,
      end: segment.end,
      extension: ext,
    });
    const filename = callbacks.usedFilenames
      ? ensureUniqueFilename(rawFilename, callbacks.usedFilenames)
      : rawFilename;

    const copiedVideo = conversion.utilizedTracks.some((t) => t.type === 'video');
    const copiedAudio = conversion.utilizedTracks.some((t) => t.type === 'audio');

    // Measure actual output duration cleanly when lightweight
    let actualStart = segment.start;
    let actualEnd = segment.end;
    try {
      const outCheck = new Input({
        formats: ALL_FORMATS,
        source: new BlobSource(blob),
      });
      try {
        const outDur = await outCheck.computeDuration();
        if (Number.isFinite(outDur) && outDur > 0) {
          actualEnd = Number((segment.start + outDur).toFixed(3));
        }
      } finally {
        outCheck.dispose();
      }
    } catch {
      actualStart = segment.start;
      actualEnd = segment.end;
    }

    return {
      blob,
      filename,
      byteSize: blob.size,
      mimeType: mime,
      copiedVideo,
      copiedAudio,
      actualStart,
      actualEnd,
      elapsedMs: Math.round(performance.now() - startedAt),
    };
  } catch (err) {
    if (err instanceof ConversionCanceledError) {
      throw new Error('Export canceled');
    }
    throw err;
  } finally {
    input.dispose();
  }
}

/**
 * Triggers a reliable device download and revokes the object URL afterward
 * so mobile browsers do not leak blob memory.
 */
export function triggerDeviceDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 8000);
}
