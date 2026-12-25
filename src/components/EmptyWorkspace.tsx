import React, { useRef, useState } from 'react';
import { FolderOpen, Headphones, Play, ShieldCheck, Smartphone } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { OwnerSignature } from './OwnerSignature';

interface EmptyWorkspaceProps {
  onFileSelected: (file: File) => void;
  onLoadDemo: () => void;
  isLoading: boolean;
  errorMessage: string | null;
}

const STUDIO_IMAGE_SRC = '/src/assets/images/podcast_studio_deck_1797770689474.jpg';

export const EmptyWorkspace: React.FC<EmptyWorkspaceProps> = ({
  onFileSelected,
  onLoadDemo,
  isLoading,
  errorMessage,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFileSelected(file);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onFileSelected(file);
    e.target.value = '';
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-10 lg:py-14">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
        {/* Left: Primary Headline & File Dropzone */}
        <div className="lg:col-span-7 flex flex-col justify-center">
          <p className="text-xs font-medium tracking-wide text-[#C93B22] dark:text-[#F06449] mb-3">
            On-device lossless stream clipper
          </p>
          <h1
            className="font-display text-3xl sm:text-4xl lg:text-[2.85rem] font-bold tracking-tight leading-[1.08] text-slate-900 dark:text-[#F1F3F5] max-w-xl"
            style={{ textWrap: 'balance' }}
          >
            Cut long podcasts into 3 to 5 minute clips with zero quality loss.
          </h1>
          <p className="mt-4 text-sm sm:text-base text-slate-600 dark:text-[#9FA6B2] leading-relaxed max-w-lg">
            Copies original video and audio streams directly without re-encoding, so your resolution, bitrate, and exact frame rate stay untouched. Everything stays on your device.
          </p>

          {/* Liquid glass dropzone surface */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`mt-7 rounded-[28px] p-5 sm:p-6 transition-all duration-300 ${
              isDragging
                ? 'glass-panel border-[#E5482E] ring-2 ring-[#E5482E]/30 scale-[1.01]'
                : 'glass-panel'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept="video/*,audio/*,.mp4,.mov,.mkv,.webm,.m4a,.mp3,.wav,.flac,.ogg,.aac,.ts"
              onChange={handleInputChange}
              className="sr-only"
              aria-label="Choose video or audio file"
            />

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => inputRef.current?.click()}
                className="glass-accent-pill inline-flex items-center justify-center gap-2.5 min-h-[48px] px-6 py-3 rounded-full disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FolderOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isLoading ? 'Reading file...' : 'Choose video or audio'}</span>
              </button>

              <button
                type="button"
                disabled={isLoading}
                onClick={onLoadDemo}
                className="glass-pill-btn inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-full text-slate-800 dark:text-[#E7E9ED] text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Try sample podcast</span>
              </button>
            </div>

            <p className="mt-4 text-xs text-slate-500 dark:text-[#98A1B0] leading-relaxed">
              MP4 · MOV · WebM · MKV · M4A · MP3 · WAV · FLAC · OGG — drop a file here or pick from device storage.
            </p>

            {errorMessage && (
              <div
                role="alert"
                className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/12 backdrop-blur-md px-4 py-3 text-sm text-red-700 dark:text-red-300"
              >
                {errorMessage}
              </div>
            )}
          </div>
        </div>

        {/* Right: Studio Visual Card with floating glass caption pill */}
        <div className="lg:col-span-5 flex flex-col">
          <div className="relative overflow-hidden rounded-[28px] border border-white/60 dark:border-white/[0.12] bg-[#13161B] shadow-[0_20px_50px_-18px_rgba(0,0,0,0.35)] aspect-[16/10] lg:aspect-auto lg:h-full min-h-[240px]">
            {!imgFailed ? (
              <img
                src={STUDIO_IMAGE_SRC}
                alt="Minimal podcast recording studio desk with dynamic microphone and headphones"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover transition-transform duration-700 ease-out hover:scale-[1.03]"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#181C24] via-[#12151B] to-[#0B0D10] text-[#9FA6B2] p-6">
                <Headphones className="w-12 h-12 text-[#E5482E] mb-3" aria-hidden="true" />
                <p className="font-display text-base font-semibold text-[#F1F3F5]">ClipDeck Studio</p>
              </div>
            )}
            <div className="absolute inset-x-3 bottom-3 rounded-2xl bg-black/45 backdrop-blur-xl border border-white/20 px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]">
              <p className="text-sm font-medium text-white">
                Direct packet copy preserves every frame
              </p>
              <p className="mt-0.5 text-xs text-white/75 font-mono-num">
                Original Codec · Same Bitrate · Same FPS
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Capability Strip below hero split */}
      <section
        aria-label="Key capabilities"
        className="mt-10 sm:mt-14 pt-8 border-t border-slate-200 dark:border-[#1E232C] grid grid-cols-1 sm:grid-cols-3 gap-6 lg:gap-8"
      >
        <div>
          <div className="flex items-center gap-2 text-slate-900 dark:text-[#F1F3F5] font-semibold text-sm">
            <ShieldCheck className="w-4 h-4 text-[#1F8A5B] shrink-0" aria-hidden="true" />
            <span>True lossless export</span>
          </div>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-[#949BA6] leading-relaxed">
            No re-encoding. Exports cut straight along container packets and keyframes so video quality and frame rate stay identical.
          </p>
        </div>

        <div>
          <div className="flex items-center gap-2 text-slate-900 dark:text-[#F1F3F5] font-semibold text-sm">
            <Headphones className="w-4 h-4 text-[#E5482E] shrink-0" aria-hidden="true" />
            <span>Smart podcast splitting</span>
          </div>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-[#949BA6] leading-relaxed">
            Auto-split into 3, 4, or 5 minute parts, detect quiet pauses, add optional overlap, and export each segment separately.
          </p>
        </div>

        <div>
          <div className="flex items-center gap-2 text-slate-900 dark:text-[#F1F3F5] font-semibold text-sm">
            <Smartphone className="w-4 h-4 text-slate-700 dark:text-[#CBD2DC] shrink-0" aria-hidden="true" />
            <span>Built for mobile</span>
          </div>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-[#949BA6] leading-relaxed">
            Low-memory safe mode, screen wake lock during batches, download spacing for Android Chrome, and full offline install support.
          </p>
          <div className="mt-4 max-w-[220px]">
            <PWAInstallButton variant="panel" />
          </div>
        </div>
      </section>

      {/* Owner & Creator Signature Plaque */}
      <div className="mt-10 sm:mt-12">
        <OwnerSignature variant="showcase" />
      </div>
    </main>
  );
};
