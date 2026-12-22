'use client';

import { useEffect, useState } from 'react';
import { reportBoundaryError } from '@/lib/error-boundary';

type Locale = 'tr' | 'en';

function resolveContext(): { locale: Locale; homeHref: string } {
  if (typeof window === 'undefined') return { locale: 'tr', homeHref: '/' };

  const path = window.location.pathname;
  if (path.startsWith('/en')) return { locale: 'en', homeHref: '/en' };
  if (path.startsWith('/admin')) return { locale: 'tr', homeHref: '/admin/dashboard' };
  return { locale: 'tr', homeHref: '/tr' };
}

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [context, setContext] = useState<{ locale: Locale; homeHref: string }>({
    locale: 'tr',
    homeHref: '/',
  });

  useEffect(() => {
    setContext(resolveContext());
    reportBoundaryError('global-error-boundary', error);
  }, [error]);

  const isTr = context.locale === 'tr';

  const button = {
    minHeight: 54,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    padding: '0 28px',
    cursor: 'pointer',
    font: 'inherit',
    fontSize: 16,
    fontWeight: 600,
    textDecoration: 'none',
  } as const;

  // Inline styles only: this page replaces the root layout, so neither the
  // stylesheet nor the fonts are guaranteed to be there.
  return (
    <html lang={context.locale}>
      <body
        style={{
          margin: 0,
          background: '#FFFFFF',
          color: '#0A0A0A',
          fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
        }}
      >
        <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', padding: '48px 24px', boxSizing: 'border-box' }}>
          <section role="alert" style={{ width: '100%', maxWidth: 560, margin: '0 auto' }}>
            <h1 style={{ margin: 0, fontSize: 'clamp(34px, 6vw, 48px)', lineHeight: 1.1, letterSpacing: '-0.03em', fontWeight: 600 }}>
              {isTr ? 'Sayfa açılamadı' : 'The page could not be opened'}
            </h1>
            <p style={{ margin: '20px 0 0', color: '#525252', fontSize: 18, lineHeight: 1.6 }}>
              {isTr
                ? 'Beklenmeyen bir hata oluştu. Yeniden deneyebilir ya da başlangıç sayfasına dönebilirsiniz.'
                : 'An unexpected error occurred. Try again, or return to the start page.'}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 32 }}>
              <button type="button" onClick={reset} style={{ ...button, border: 0, background: '#0A0A0A', color: '#FFFFFF' }}>
                {isTr ? 'Yeniden dene' : 'Try again'}
              </button>
              <a href={context.homeHref} style={{ ...button, border: '1px solid #D4D4D4', color: '#0A0A0A' }}>
                {isTr ? 'Başlangıç sayfasına dön' : 'Return to the start page'}
              </a>
            </div>
            {error.digest ? (
              <p style={{ margin: '40px 0 0', color: '#6B6B6B', fontSize: 14 }}>
                {isTr ? 'Hata kodu' : 'Error code'}: {error.digest}
              </p>
            ) : null}
          </section>
        </main>
      </body>
    </html>
  );
}
