/**
 * Universal export saver for ClipDeck across:
 * 1. Android APK (Capacitor native ClipDeckMedia plugin -> MediaStore Gallery/Movies,
 *    Downloads, Music, SAF custom folder picker, and native Share Sheet via chunked streaming)
 * 2. Desktop / Chromium Web (File System Access API folder picker / Save As dialog)
 * 3. Mobile Browsers (Web Share API or reliable anchor download fallback)
 */
import type { SaveDestination } from '../types';
import { triggerDeviceDownload } from './mediaEngine';
import { shareExportedFile } from './exportTools';

export interface SaveOutcome {
  saved: boolean;
  locationLabel: string;
  usedFallback?: boolean;
  message?: string;
}

export interface SaveDestinationMeta {
  id: SaveDestination;
  label: string;
  shortLabel: string;
  description: string;
}

export const SAVE_DESTINATIONS: readonly SaveDestinationMeta[] = [
  {
    id: 'gallery',
    label: 'Gallery / Movies',
    shortLabel: 'Gallery',
    description: 'Saves videos to Movies/ClipDeck (shows immediately in Gallery / Photos on Android).',
  },
  {
    id: 'downloads',
    label: 'Downloads',
    shortLabel: 'Downloads',
    description: 'Saves clips to Download/ClipDeck or your browser Downloads folder.',
  },
  {
    id: 'music',
    label: 'Music / Podcasts',
    shortLabel: 'Music',
    description: 'Saves audio clips to Music/ClipDeck so podcast apps can find them.',
  },
  {
    id: 'choose',
    label: 'Choose folder',
    shortLabel: 'Folder',
    description: 'Pick any exact folder on your device (SD card, Videos, custom folder).',
  },
  {
    id: 'share',
    label: 'Share / Save to…',
    shortLabel: 'Share',
    description: 'Open system Share sheet to save to Photos, Files, Drive, CapCut, or apps.',
  },
];

interface NativeClipDeckMediaPlugin {
  beginSave(opts: {
    filename: string;
    mimeType: string;
    destination: SaveDestination;
  }): Promise<{ sessionId: string; displayPath: string }>;
  appendChunk(opts: { sessionId: string; chunkBase64: string }): Promise<void>;
  finishSave(opts: { sessionId: string }): Promise<{ uri: string; displayPath: string }>;
  abortSave(opts: { sessionId: string }): Promise<void>;
  pickFolder(): Promise<{ name: string; uri: string } | null>;
  getPickedFolder(): Promise<{ name: string; uri: string } | null>;
  shareSaved(opts: { uri: string; mimeType: string; title: string }): Promise<void>;
}

interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  Plugins?: {
    ClipDeckMedia?: NativeClipDeckMediaPlugin;
  };
}

interface FsaDirectoryHandle {
  name: string;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<{
    createWritable(): Promise<{
      write(data: Blob): Promise<void>;
      close(): Promise<void>;
    }>;
  }>;
  queryPermission?: (desc: { mode: 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (desc: { mode: 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

type WindowWithPickers = Window & {
  Capacitor?: CapacitorBridge;
  showDirectoryPicker?: (opts?: { mode?: 'readwrite'; id?: string }) => Promise<FsaDirectoryHandle>;
  showSaveFilePicker?: (opts?: {
    suggestedName?: string;
    types?: Array<{ description: string; accept: Record<string, string[]> }>;
  }) => Promise<{
    name: string;
    createWritable(): Promise<{
      write(data: Blob): Promise<void>;
      close(): Promise<void>;
    }>;
  }>;
};

// Session-cached Web File System Access directory handle (not serializable in localStorage)
let webDirectoryHandle: FsaDirectoryHandle | null = null;
const CHUNK_BYTES = 384 * 1024; // 384 KB raw -> 512 KB base64 (safe for Android Capacitor bridge)

function getNativePlugin(): NativeClipDeckMediaPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as WindowWithPickers).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins?.ClipDeckMedia ?? null;
}

export function isNativeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as WindowWithPickers).Capacitor?.isNativePlatform?.());
}

export function supportsDirectoryPicker(): boolean {
  if (getNativePlugin()) return true;
  if (typeof window === 'undefined') return false;
  return typeof (window as WindowWithPickers).showDirectoryPicker === 'function';
}

export function supportsSaveFilePicker(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof (window as WindowWithPickers).showSaveFilePicker === 'function';
}

export function getWebFolderName(): string | null {
  return webDirectoryHandle?.name ?? null;
}

export async function getActiveFolderName(): Promise<string | null> {
  const native = getNativePlugin();
  if (native) {
    try {
      const info = await native.getPickedFolder();
      return info?.name ?? null;
    } catch {
      return null;
    }
  }
  return webDirectoryHandle?.name ?? null;
}

export async function pickCustomSaveFolder(): Promise<{ ok: boolean; name?: string; message?: string }> {
  const native = getNativePlugin();
  if (native) {
    try {
      const res = await native.pickFolder();
      if (res?.name) {
        return { ok: true, name: res.name };
      }
      return { ok: false, message: 'No folder selected.' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('cancel')) {
        return { ok: false, message: 'Folder selection canceled.' };
      }
      return { ok: false, message: 'Could not open folder picker on this device.' };
    }
  }

  const win = window as WindowWithPickers;
  if (typeof win.showDirectoryPicker === 'function') {
    try {
      const handle = await win.showDirectoryPicker({ mode: 'readwrite', id: 'clipdeck-exports' });
      webDirectoryHandle = handle;
      return { ok: true, name: handle.name };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { ok: false, message: 'Folder selection canceled.' };
      }
      return { ok: false, message: 'Folder picker was blocked or unsupported here.' };
    }
  }

  return {
    ok: false,
    message: 'Folder picker is supported in the Android APK or Chrome/Edge desktop. Using Downloads or Share.',
  };
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

async function saveViaNativeAndroid(
  plugin: NativeClipDeckMediaPlugin,
  blob: Blob,
  filename: string,
  mimeType: string,
  destination: SaveDestination
): Promise<SaveOutcome> {
  const { sessionId, displayPath } = await plugin.beginSave({
    filename,
    mimeType: mimeType || blob.type || 'video/mp4',
    destination,
  });

  try {
    const total = blob.size;
    let offset = 0;
    while (offset < total) {
      const slice = blob.slice(offset, Math.min(total, offset + CHUNK_BYTES));
      const buf = new Uint8Array(await slice.arrayBuffer());
      await plugin.appendChunk({
        sessionId,
        chunkBase64: uint8ToBase64(buf),
      });
      offset += slice.size;
    }

    const finished = await plugin.finishSave({ sessionId });

    if (destination === 'share' && finished.uri) {
      await plugin.shareSaved({
        uri: finished.uri,
        mimeType: mimeType || blob.type || 'video/mp4',
        title: filename,
      });
      return { saved: true, locationLabel: 'Share sheet' };
    }

    return {
      saved: true,
      locationLabel: finished.displayPath || displayPath || destination,
    };
  } catch (err) {
    await plugin.abortSave({ sessionId }).catch(() => {});
    throw err;
  }
}

async function ensureWebDirectoryPermission(handle: FsaDirectoryHandle): Promise<boolean> {
  try {
    if (handle.queryPermission) {
      const status = await handle.queryPermission({ mode: 'readwrite' });
      if (status === 'granted') return true;
    }
    if (handle.requestPermission) {
      const req = await handle.requestPermission({ mode: 'readwrite' });
      return req === 'granted';
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Saves an exported clip to the user's chosen destination with graceful fallbacks.
 */
export async function saveExportedClip(params: {
  blob: Blob;
  filename: string;
  mimeType: string;
  destination: SaveDestination;
  isBatch?: boolean;
}): Promise<SaveOutcome> {
  const { blob, filename, mimeType, destination, isBatch = false } = params;
  const safeMime = mimeType || blob.type || 'application/octet-stream';

  // 1. Native Android Capacitor APK -> MediaStore / SAF / Share Sheet
  const native = getNativePlugin();
  if (native) {
    try {
      return await saveViaNativeAndroid(native, blob, filename, safeMime, destination);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Native save failed.';
      // If user chose custom folder and hasn't picked one yet, propagate clean message
      if (msg.toLowerCase().includes('no folder')) {
        return { saved: false, locationLabel: 'Folder', message: 'Tap "Folder" to choose a save folder first.' };
      }
      throw new Error(msg);
    }
  }

  // 2. Web Share sheet destination (saves directly to Photos/Gallery on iOS/Android browsers!)
  if (destination === 'share' && !isBatch) {
    const shared = await shareExportedFile(blob, filename, safeMime);
    if (shared) {
      return { saved: true, locationLabel: 'Share sheet' };
    }
    triggerDeviceDownload(blob, filename);
    return {
      saved: true,
      locationLabel: 'Downloads',
      usedFallback: true,
      message: 'Share sheet unavailable — saved to Downloads instead.',
    };
  }

  // 3. Web Custom Folder (File System Access API)
  const win = window as WindowWithPickers;
  if (destination === 'choose') {
    if (webDirectoryHandle && (await ensureWebDirectoryPermission(webDirectoryHandle))) {
      const fileHandle = await webDirectoryHandle.getFileHandle(filename, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(blob);
      await writable.close();
      return { saved: true, locationLabel: webDirectoryHandle.name };
    }

    if (!isBatch && typeof win.showSaveFilePicker === 'function') {
      try {
        const ext = filename.includes('.') ? filename.slice(filename.lastIndexOf('.')) : '.mp4';
        const fileHandle = await win.showSaveFilePicker({
          suggestedName: filename,
          types: [{ description: 'Media clip', accept: { [safeMime]: [ext] } }],
        });
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
        return { saved: true, locationLabel: fileHandle.name };
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return { saved: false, locationLabel: 'Canceled', message: 'Save canceled.' };
        }
      }
    }
  }

  // 4. Reliable browser download fallback (Downloads folder)
  triggerDeviceDownload(blob, filename);
  return {
    saved: true,
    locationLabel: destination === 'gallery' ? 'Downloads (tap Share → Save Video for Gallery)' : 'Downloads',
    usedFallback: destination !== 'downloads',
  };
}
