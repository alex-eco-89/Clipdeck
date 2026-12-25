import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'panel';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  const buttonClasses =
    variant === 'header'
      ? 'glass-pill-btn inline-flex items-center justify-center gap-1.5 h-9 w-9 sm:h-10 sm:w-auto sm:px-4 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 text-slate-800 dark:text-[#F1F3F5] cursor-pointer'
      : 'glass-ink-pill inline-flex items-center justify-center gap-2 min-h-[46px] w-full px-5 py-2.5 rounded-full text-sm font-semibold whitespace-nowrap cursor-pointer';

  const label = isInstallable ? 'Install app' : 'Install on phone';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label={label}
        title={label}
        className={buttonClasses}
      >
        <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span className={variant === 'header' ? 'hidden sm:inline' : 'inline'}>{label}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-md p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="animate-modal-in glass-hotbar w-full sm:max-w-md rounded-t-[32px] sm:rounded-[30px] p-6 pb-safe text-slate-900 dark:text-[#F1F3F5]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-400/50 dark:bg-white/25 mx-auto mb-4 sm:hidden" aria-hidden="true" />
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-accent-soft border border-accent-soft text-accent flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="install-guide-title" className="font-display text-lg font-semibold text-slate-900 dark:text-[#F1F3F5]">
                    Install ClipDeck
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-[#98A1B0]">Works offline with zero uploads</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="press-smooth w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-black/5 dark:text-[#98A1B0] dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-sm text-slate-700 dark:text-[#D5DAE2] leading-relaxed">
              {isIOS ? (
                <ol className="space-y-2.5 list-decimal list-inside">
                  <li>Tap the <strong>Share</strong> icon in Safari.</li>
                  <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                  <li>Tap <strong>Add</strong> to launch ClipDeck full screen.</li>
                </ol>
              ) : (
                <>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-[#F1F3F5] mb-1">
                      {isAndroid ? 'Android (Chrome)' : 'Chrome on Android'}
                    </p>
                    <ol className="space-y-1.5 list-decimal list-inside text-slate-600 dark:text-[#B4BBC6]">
                      <li>Open this page in Chrome on your phone.</li>
                      <li>Tap the <strong>three dots menu</strong> in the top-right corner.</li>
                      <li>Choose <strong>Add to Home screen</strong> or <strong>Install app</strong>.</li>
                    </ol>
                  </div>
                  <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.1]">
                    <p className="font-semibold text-slate-900 dark:text-[#F1F3F5] mb-1">Samsung Internet</p>
                    <ol className="space-y-1.5 list-decimal list-inside text-slate-600 dark:text-[#B4BBC6]">
                      <li>Tap the <strong>menu icon</strong> at the bottom right.</li>
                      <li>Tap <strong>Add page to</strong>, then <strong>Home screen</strong>.</li>
                    </ol>
                  </div>
                </>
              )}
              <p className="text-xs text-slate-500 dark:text-[#98A1B0] pt-1">
                Tip: In Settings, keep Low-Memory Safe Mode enabled on 4 GB–6 GB phones when splitting long episodes.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="glass-ink-pill mt-6 w-full min-h-[46px] rounded-full text-sm font-semibold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
