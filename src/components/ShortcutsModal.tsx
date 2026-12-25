import React from 'react';
import { Keyboard, X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: 'Space / K', action: 'Play or pause playback' },
  { keys: '← / →', action: 'Seek back / forward 5s (Shift: 15s)' },
  { keys: 'J / L', action: 'Seek back / forward 10s' },
  { keys: 'S', action: 'Split clip at playhead' },
  { keys: 'I / O', action: 'Set In / Out point on active clip' },
  { keys: 'R', action: 'Toggle active clip loop' },
  { keys: 'M', action: 'Mute or unmute audio' },
  { keys: '[ / ]', action: 'Jump to previous / next clip' },
  { keys: '?', action: 'Toggle this shortcuts guide' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-md p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-modal-in glass-hotbar w-full sm:max-w-md rounded-t-[32px] sm:rounded-[30px] p-6 pb-safe text-slate-900 dark:text-[#F1F3F5]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-400/50 dark:bg-white/25 mx-auto mb-4 sm:hidden" aria-hidden="true" />
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-accent-soft border border-accent-soft text-accent flex items-center justify-center shrink-0">
              <Keyboard className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="shortcuts-modal-title" className="font-display text-lg font-semibold">
                Keyboard shortcuts
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#98A1B0]">Fast precision editing on desktop</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts guide"
            className="press-smooth w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-black/5 dark:text-[#98A1B0] dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <ul className="mt-5 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {SHORTCUTS.map((item) => (
            <li key={item.keys} className="py-2.5 flex items-center justify-between gap-3 text-xs">
              <span className="text-slate-700 dark:text-[#D5DAE2]">{item.action}</span>
              <kbd className="glass-track px-2.5 py-1 rounded-full font-mono-num text-[11px] font-semibold text-slate-900 dark:text-[#F1F3F5] whitespace-nowrap shrink-0">
                {item.keys}
              </kbd>
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={onClose}
          className="glass-ink-pill mt-6 w-full min-h-[44px] rounded-full text-sm font-semibold cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
};
