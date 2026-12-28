'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';
import { reportBoundaryError, scheduleTransientRetry } from '@/lib/error-boundary';
import type { Locale } from '@/lib/translations';
import { parseReviewLocale } from './review-locale';

export default function QrLandingError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportBoundaryError('qr-landing-error-boundary', error);
    return scheduleTransientRetry('qr-landing', error, reset);
  }, [error, reset]);

  const [locale, setLocale] = useState<Locale>('tr');
  useEffect(() => {
    const hl = new URLSearchParams(window.location.search).get('hl');
    const next = parseReviewLocale(hl) ?? parseReviewLocale(navigator.language);
    if (next) setLocale(next);
  }, []);
  const isTr = locale === 'tr';

  return (
    <div lang={locale} className="flex min-h-[100dvh] flex-col bg-[#F6F6F6]">
      <div
        className="shrink-0 bg-[#111110]"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)', height: 'calc(96px + env(safe-area-inset-top, 0px))' }}
        aria-hidden
      />
      <div className="relative z-[1] -mt-6 flex w-full flex-1 flex-col items-center rounded-t-[28px] bg-white px-6 pb-12 pt-10 text-center sm:mx-auto sm:mb-10 sm:max-w-[440px] sm:flex-none sm:rounded-[28px]">
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-[#F4FBDC] text-[#111110]">
          <AlertTriangle size={24} strokeWidth={2} aria-hidden />
        </div>
        <h1
          className="text-[24px] font-bold leading-[1.2] tracking-[-0.02em] text-[#111110]"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {isTr ? 'Sayfa yüklenemedi' : 'The page could not load'}
        </h1>
        <p className="mt-3 max-w-[320px] text-[14px] leading-relaxed text-[#737373]">
          {isTr
            ? 'Şu anda bu sayfayı açamıyoruz. Lütfen biraz sonra tekrar dene.'
            : 'We cannot open this page right now. Please try again shortly.'}
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-7 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#111110] px-6 text-[16px] font-semibold text-white transition-colors duration-200 hover:bg-[#2B2B2A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#111110] focus-visible:ring-offset-2"
        >
          <RefreshCw size={16} strokeWidth={2} aria-hidden />
          {isTr ? 'Tekrar dene' : 'Try again'}
        </button>
      </div>
    </div>
  );
}
