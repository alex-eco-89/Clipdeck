export type BoundaryPolicy = 'expand' | 'shrink';

export type OutputContainer = 'original' | 'mp4' | 'mov' | 'webm' | 'mkv' | 'm4a' | 'wav' | 'mp3';

export type SegmentStatus = 'idle' | 'queued' | 'exporting' | 'saved' | 'error';

export type WorkspaceTab = 'cut' | 'clips' | 'export' | 'settings';

export type ThemeMode = 'dark' | 'light';

export type ThemePalette = 'studio' | 'ios' | 'oneui' | 'coloros' | 'amber' | 'rose';

export type SaveDestination = 'gallery' | 'downloads' | 'music' | 'choose' | 'share';

export type SplitMode = 'fixed' | 'smart';

export interface MediaMetadata {
  id: string;
  fileName: string;
  baseName: string;
  fileSize: number;
  mimeType: string;
  formatName: string;
  fileExtension: string;
  duration: number;
  hasVideo: boolean;
  hasAudio: boolean;
  videoCodec: string | null;
  videoCodecFull: string | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  fpsIsConstant: boolean | null;
  videoBitrate: number | null;
  audioCodec: string | null;
  audioSampleRate: number | null;
  audioChannels: number | null;
  audioBitrate: number | null;
  totalBitrate: number | null;
  isLargeFile: boolean;
  rotation: number;
}

export interface ClipSegment {
  id: string;
  index: number;
  title: string;
  start: number;
  end: number;
  selected: boolean;
  status: SegmentStatus;
  progress: number;
  exportedBytes: number | null;
  exportedFilename: string | null;
  actualStart: number | null;
  actualEnd: number | null;
  errorMessage: string | null;
  /** Optional chapter / note description */
  note: string;
}

export interface ExportSettings {
  /** Default segment duration in seconds (180 = 3m, 240 = 4m, 300 = 5m) */
  defaultDurationSec: number;
  /** Optional smart split window min/max in seconds */
  smartMinSec: number;
  smartMaxSec: number;
  /** Overlap added before each segment after the first (0..15s) */
  overlapSec: number;
  /** Merge trailing segment shorter than this threshold (sec) into previous */
  minTailSec: number;
  /** Snap segment cuts to nearest keyframes for zero-reencode lossless integrity */
  snapToKeyframes: boolean;
  /** Mediabunny boundary policy when cutting near keyframes */
  boundaryPolicy: BoundaryPolicy;
  /** Container strategy: match source container by default */
  outputContainer: OutputContainer;
  /** Filename template: supports {title}, {part}, {n}, {start}, {end}, {dur} */
  filenameTemplate: string;
  /** Keep screen awake while exporting batches (recommended on phones) */
  keepAwake: boolean;
  /** Low-memory streaming mode for mobile devices */
  lowMemoryMode: boolean;
  /** Delay between sequential batch downloads (ms) so Android Chrome saves all files */
  batchDelayMs: number;
  /** Auto-trim tiny silence on smart split */
  splitMode: SplitMode;
  /** Export video + audio or audio-only stream copy */
  audioOnly: boolean;
  /** Preferred theme */
  theme: ThemeMode;
  /** OS-inspired accent & ambient color palette */
  palette: ThemePalette;
  /** Where exported clips should be saved (Gallery, Downloads, Music, Custom Folder, or Share) */
  saveDestination: SaveDestination;
}

export interface ProjectDraft {
  fingerprint: string;
  fileName: string;
  fileSize: number;
  duration: number;
  updatedAt: number;
  segments: Array<Pick<ClipSegment, 'id' | 'index' | 'title' | 'start' | 'end' | 'selected' | 'note'>>;
}

export interface AutoSplitOptions {
  targetDurationSec: number;
  overlapSec?: number;
  minTailSec?: number;
  keyframes?: number[];
  boundaryPolicy?: BoundaryPolicy;
  titlePrefix?: string;
}

export interface SmartSplitOptions {
  peaks: number[];
  minDurationSec: number;
  maxDurationSec: number;
  targetDurationSec: number;
  overlapSec?: number;
  keyframes?: number[];
  boundaryPolicy?: BoundaryPolicy;
  titlePrefix?: string;
}

export interface ExportResult {
  blob: Blob;
  filename: string;
  byteSize: number;
  mimeType: string;
  copiedVideo: boolean;
  copiedAudio: boolean;
  actualStart: number;
  actualEnd: number;
  elapsedMs: number;
}
