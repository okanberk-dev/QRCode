'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { reportBoundaryError, scheduleTransientRetry } from '@/lib/error-boundary';

const COPY = {
  tr: {
    title: 'Sayfa yüklenemedi',
    body: 'Geçici bir hata oluştu. Yeniden deneyin; sorun sürerse birkaç dakika sonra tekrar bakın.',
    retry: 'Yeniden dene',
    home: 'Ana sayfaya dön',
    reference: 'Hata kodu',
  },
  en: {
    title: 'The page could not be loaded',
    body: 'A temporary error occurred. Try again; if it keeps happening, come back in a few minutes.',
    retry: 'Try again',
    home: 'Back to home',
    reference: 'Error code',
  },
} as const;

export default function LocaleError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const locale = /^\/en(\/|$)/.test(usePathname() ?? '') ? 'en' : 'tr';
  const copy = COPY[locale];

  useEffect(() => {
    reportBoundaryError('locale-error-boundary', error);
    return scheduleTransientRetry('locale', error, reset);
  }, [error, reset]);

  const button =
    'inline-flex min-h-[54px] items-center justify-center rounded-full px-7 text-[16px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2';

  return (
    <main className="flex min-h-dvh items-center bg-white px-5 py-16 font-sans text-[#0A0A0A] sm:px-10">
      <div className="mx-auto w-full max-w-[560px]" role="alert">
        <h1 className="text-[38px] font-medium leading-[1.08] tracking-[-0.025em] sm:text-[52px]" style={{ textWrap: 'balance' }}>
          {copy.title}
        </h1>
        <p className="mt-5 text-[18px] leading-[1.6] text-[#525252]">{copy.body}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <button type="button" onClick={reset} className={`${button} bg-[#0A0A0A] text-white hover:bg-[#262626]`}>
            {copy.retry}
          </button>
          <Link href={`/${locale}`} className={`${button} border border-[#D4D4D4] hover:border-[#0A0A0A]`}>
            {copy.home}
          </Link>
        </div>
        {error.digest ? (
          <p className="mt-10 text-[14px] text-[#6B6B6B]">
            {copy.reference}: {error.digest}
          </p>
        ) : null}
      </div>
    </main>
  );
}
