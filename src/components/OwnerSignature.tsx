import React, { useState } from 'react';
import { ArrowUpRight, Check, Copy } from 'lucide-react';

export const OWNER_NAME = 'Amit Kumar';
export const OWNER_INSTA_HANDLE = '@amit.eco';
export const OWNER_INSTA_URL = 'https://instagram.com/amit.eco';

interface OwnerSignatureProps {
  variant?: 'showcase' | 'footer';
}

const InstagramMark: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="2.5" y="2.5" width="19" height="19" rx="5.2" />
    <circle cx="12" cy="12" r="4.1" />
    <circle cx="17.6" cy="6.4" r="0.9" fill="currentColor" stroke="none" />
  </svg>
);

/**
 * Precision registration seal with AK monogram — inspired by broadcast mastering
 * console maker plates. Zero glow, pure crisp geometric craft.
 */
const MonogramSeal: React.FC = () => (
  <div className="relative w-16 h-16 sm:w-[76px] sm:h-[76px] shrink-0 select-none" aria-hidden="true">
    <svg viewBox="0 0 80 80" className="w-full h-full">
      {/* Outer calibrated dial ring */}
      <circle
        cx="40"
        cy="40"
        r="37"
        className="stroke-slate-300 dark:stroke-[#2A313D]"
        strokeWidth="1"
        fill="none"
      />
      {/* Vermilion active registration arc (top-right quadrant) */}
      <path
        d="M 40 3 A 37 37 0 0 1 77 40"
        stroke="#E5482E"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      {/* Subtle compass/frame ticks */}
      <line x1="40" y1="0" x2="40" y2="6" stroke="#E5482E" strokeWidth="1.5" />
      <line x1="40" y1="74" x2="40" y2="80" className="stroke-slate-400 dark:stroke-[#475061]" strokeWidth="1" />
      <line x1="0" y1="40" x2="6" y2="40" className="stroke-slate-400 dark:stroke-[#475061]" strokeWidth="1" />
      <line x1="74" y1="40" x2="80" y2="40" className="stroke-slate-400 dark:stroke-[#475061]" strokeWidth="1" />
      {/* Inner recessed matte plate */}
      <circle
        cx="40"
        cy="40"
        r="29.5"
        className="fill-slate-100 dark:fill-[#191D25] stroke-slate-200 dark:stroke-[#2B3340]"
        strokeWidth="1"
      />
    </svg>
    <span className="absolute inset-0 flex items-center justify-center font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F1F3F5]">
      AK
    </span>
  </div>
);

export const OwnerSignature: React.FC<OwnerSignatureProps> = ({ variant = 'showcase' }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(OWNER_INSTA_HANDLE);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = OWNER_INSTA_HANDLE;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      } finally {
        textarea.remove();
      }
    }
  };

  if (variant === 'footer') {
    return (
      <footer className="mt-8 pt-4 border-t border-slate-200/80 dark:border-[#1B2028] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-[#8E96A4]">
        <span>
          Designed &amp; owned by{' '}
          <strong className="font-semibold text-slate-800 dark:text-[#E7E9ED]">{OWNER_NAME}</strong>
        </span>
        <a
          href={OWNER_INSTA_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="group inline-flex items-center gap-1.5 font-mono-num text-slate-600 dark:text-[#A9B1BE] hover:text-[#E5482E] dark:hover:text-[#F06449] transition-colors"
        >
          <InstagramMark className="w-3.5 h-3.5 shrink-0" />
          <span>{OWNER_INSTA_HANDLE}</span>
          <ArrowUpRight
            className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            aria-hidden="true"
          />
        </a>
      </footer>
    );
  }

  // Subtle decorative broadcast ruler bars etched quietly on the right side
  const rulerBars = [18, 32, 24, 48, 38, 62, 44, 28, 56, 70, 42, 30, 52, 22, 36, 16];

  return (
    <section
      aria-label="Creator and owner details"
      className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-[#262C36] bg-white dark:bg-[#111419] p-6 sm:p-8"
    >
      {/* Delicate ambient studio key-light (subtle, zero neon glow) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[radial-gradient(circle,rgba(229,72,46,0.10)_0%,transparent_68%)] dark:bg-[radial-gradient(circle,rgba(229,72,46,0.14)_0%,transparent_68%)]"
      />

      {/* Precision hairline corner crop marks */}
      <span aria-hidden="true" className="pointer-events-none absolute top-3 left-3 w-2.5 h-2.5 border-t border-l border-slate-300 dark:border-[#343C4A]" />
      <span aria-hidden="true" className="pointer-events-none absolute top-3 right-3 w-2.5 h-2.5 border-t border-r border-slate-300 dark:border-[#343C4A]" />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-3 left-3 w-2.5 h-2.5 border-b border-l border-slate-300 dark:border-[#343C4A]" />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-3 right-3 w-2.5 h-2.5 border-b border-r border-slate-300 dark:border-[#343C4A]" />

      {/* Quiet etched acoustic bars backdrop on wide screens */}
      <div
        aria-hidden="true"
        className="pointer-events-none hidden md:flex items-end gap-1.5 absolute right-10 bottom-0 h-20 opacity-[0.07] dark:opacity-[0.09]"
      >
        {rulerBars.map((h, i) => (
          <div
            key={i}
            style={{ height: `${h}%` }}
            className={`w-[3px] rounded-t-[1px] ${
              i === 9 ? 'bg-[#E5482E]' : 'bg-slate-900 dark:bg-white'
            }`}
          />
        ))}
      </div>

      <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        {/* Identity Lockup */}
        <div className="flex items-center gap-4 sm:gap-5">
          <MonogramSeal />

          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-[#C93B22] dark:text-[#F06449]">
              Owner &amp; creator
            </p>
            <h2 className="mt-0.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-[#F1F3F5] leading-tight">
              {OWNER_NAME}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-[#949BA6]">
              ClipDeck Studio <span aria-hidden="true">·</span>{' '}
              <span className="font-mono-num text-slate-700 dark:text-[#C8CFD9] whitespace-nowrap">
                <span className="hidden sm:inline">Instagram </span>
                {OWNER_INSTA_HANDLE}
              </span>
            </p>
          </div>
        </div>

        {/* Interactive Instagram Actions */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href={OWNER_INSTA_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-[#F1F3F5] text-white dark:text-[#0B0D10] hover:bg-[#E5482E] dark:hover:bg-[#E5482E] dark:hover:text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-200"
          >
            <InstagramMark className="w-4 h-4 shrink-0" />
            <span>{OWNER_INSTA_HANDLE}</span>
            <ArrowUpRight
              className="w-4 h-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden="true"
            />
          </a>

          <button
            type="button"
            onClick={handleCopy}
            aria-label={copied ? 'Instagram handle copied' : `Copy Instagram handle ${OWNER_INSTA_HANDLE}`}
            className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-[#2E3542] text-slate-700 dark:text-[#D1D5DC] hover:bg-slate-100 dark:hover:bg-[#1B2029] text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[#1F8A5B] dark:text-[#5DD39E]" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
};
