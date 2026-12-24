'use client';

// The welcome of a QR scan or NFC tap (CLAUDE.md §61): the business's colour,
// its logo, its name. One tap plays the chime (browsers allow sound only
// after a touch) and closes the screen into the point that was touched;
// without a tap it leaves silently. Once per phone and business: the cookie
// written here is read by the pages before they draw it again. Never shown
// under prefers-reduced-motion.
import { useCallback, useEffect, useRef, useState } from 'react';
import { arrivalCookieName } from '@/lib/loyalty-device';
import { haptic, playSound, unlockAudio } from '@/lib/loyalty-sound';
import BusinessMark from './BusinessMark';

const AUTO_CLOSE_MS = 6000;
const EXIT_MS = 760;
/** 400 days, the longest a browser keeps a cookie. */
const REMEMBER_S = 400 * 86_400;

export default function ArrivalSplash({
  locale,
  slug,
  businessName,
  logoUrl,
  accentColor,
  band,
  onBand,
  line,
}: {
  locale: 'tr' | 'en';
  slug: string;
  businessName: string;
  logoUrl: string | null;
  accentColor: string | null;
  band: string;
  onBand: string;
  line: string;
}) {
  const [open, setOpen] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  const close = useCallback(
    (at: { x: number; y: number } | null, tapped: boolean) => {
      if (leaving) return;
      if (tapped) {
        unlockAudio();
        playSound('welcome');
        haptic([10, 40, 18]);
      }
      if (at) {
        root.current?.style.setProperty('--bzl-x', `${at.x}px`);
        root.current?.style.setProperty('--bzl-y', `${at.y}px`);
      }
      setLeaving(true);
      window.setTimeout(() => setOpen(false), EXIT_MS);
    },
    [leaving],
  );

  useEffect(() => {
    document.cookie = `${arrivalCookieName(slug)}=1; path=/l/${slug}; max-age=${REMEMBER_S}; samesite=lax`;
    // CSS hides the screen under reduced motion; drop it without locking scroll.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setOpen(false);
      return;
    }
    root.current?.focus({ preventScroll: true });
    const timer = window.setTimeout(() => close(null, false), AUTO_CLOSE_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = before;
    };
  }, [open]);

  if (!open) return null;
  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label={businessName}
      tabIndex={-1}
      data-leaving={leaving}
      className="bzl-splash bzl-tap fixed inset-0 z-[90] flex flex-col px-6 text-center outline-none"
      style={{ background: band, color: onBand, fontFamily: 'var(--font-jakarta), var(--font-inter), system-ui, sans-serif' }}
      onPointerUp={(e) => close({ x: e.clientX, y: e.clientY }, true)}
      onKeyDown={(e) => e.key === 'Escape' && close(null, false)}
    >
      <div className="flex flex-1 flex-col items-center justify-center">
        <span className="relative">
          {[0, 1].map((i) => (
            <span
              key={i}
              aria-hidden="true"
              className="bzl-ripple absolute inset-0 rounded-[34px] border-[1.5px] border-current"
              style={{ animationDelay: `${i * 1.1}s` }}
            />
          ))}
          <span className="bzl-pop relative block">
            <BusinessMark name={businessName} logoUrl={logoUrl} accentColor={accentColor} size={112} onCard />
          </span>
        </span>
        <p
          className="bzl-rise mt-10 max-w-[340px] text-[32px] font-semibold leading-[1.1] tracking-[-0.03em] [overflow-wrap:anywhere]"
          style={{ animationDelay: '180ms' }}
        >
          {businessName}
        </p>
        <p className="bzl-rise mt-3 max-w-[300px] text-balance text-[17px] leading-[1.4]" style={{ animationDelay: '260ms' }}>
          {line}
        </p>
      </div>
      <button
        type="button"
        // Enter and Space arrive as a click without a pointer; a finger is handled by the whole screen.
        onClick={(e) => e.detail === 0 && close(null, true)}
        className="mx-auto min-h-[60px] w-full max-w-[420px] rounded-full text-[18px] font-semibold tracking-[-0.01em] outline-current outline-offset-4 focus-visible:outline-2"
        style={{ background: onBand, color: band, marginBottom: 'max(20px, env(safe-area-inset-bottom))' }}
      >
        {locale === 'tr' ? 'Devam et' : 'Continue'}
      </button>
    </div>
  );
}
