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
      ? 'inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 border border-slate-300 dark:border-[#2B313C] text-slate-800 dark:text-[#F1F3F5] hover:bg-slate-100 dark:hover:bg-[#1A1E25] transition-colors cursor-pointer'
      : 'inline-flex items-center justify-center gap-2 min-h-[46px] w-full px-5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap bg-slate-900 hover:bg-slate-800 dark:bg-[#1D222B] dark:hover:bg-[#262D38] text-white dark:text-[#F1F3F5] border border-slate-900 dark:border-[#2F3643] transition-colors cursor-pointer';

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClasses}>
        <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{isInstallable ? 'Install app' : 'Install on phone'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#13161B] border border-slate-200 dark:border-[#252A33] p-6 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-[#2F3642] mx-auto mb-4 sm:hidden" aria-hidden="true" />
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E5482E]/12 text-[#E5482E] flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="install-guide-title" className="font-display text-lg font-semibold text-slate-900 dark:text-[#F1F3F5]">
                    Install ClipDeck
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-[#949BA6]">Works offline with zero uploads</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:text-[#949BA6] dark:hover:bg-[#1E232B] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-sm text-slate-700 dark:text-[#D1D5DC] leading-relaxed">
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
                  <div className="pt-3 border-t border-slate-200 dark:border-[#252A33]">
                    <p className="font-semibold text-slate-900 dark:text-[#F1F3F5] mb-1">Samsung Internet</p>
                    <ol className="space-y-1.5 list-decimal list-inside text-slate-600 dark:text-[#B4BBC6]">
                      <li>Tap the <strong>menu icon</strong> at the bottom right.</li>
                      <li>Tap <strong>Add page to</strong>, then <strong>Home screen</strong>.</li>
                    </ol>
                  </div>
                </>
              )}
              <p className="text-xs text-slate-500 dark:text-[#949BA6] pt-1">
                Tip: In Settings, keep Low-Memory Safe Mode enabled on 4 GB–6 GB phones when splitting long episodes.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full min-h-[46px] rounded-xl bg-slate-900 dark:bg-[#F1F3F5] text-white dark:text-[#0B0D10] text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
