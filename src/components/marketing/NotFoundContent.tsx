'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import BuazeLogo from '@/components/marketing/BuazeLogo';

const isEnPath = (path: string) => /^\/en(\/|$)/.test(path);

const COPY = {
  tr: {
    home: 'Buaze ana sayfa',
    title: 'Bu sayfa bulunamadı',
    body: 'Aradığınız sayfa taşınmış ya da kaldırılmış olabilir. Adresi kontrol edebilir ya da aşağıdaki sayfalardan devam edebilirsiniz.',
    back: 'Ana sayfaya dön',
    links: [
      { path: '/features', label: 'Özellikler' },
      { path: '/pricing', label: 'Fiyatlandırma' },
      { path: '/help', label: 'Yardım merkezi' },
      { path: '/blog', label: 'Blog' },
      { path: '/contact', label: 'İletişim' },
    ],
  },
  en: {
    home: 'Buaze home',
    title: 'This page could not be found',
    body: 'The page may have been moved or removed. Check the address, or continue from one of the pages below.',
    back: 'Back to home',
    links: [
      { path: '/features', label: 'Features' },
      { path: '/pricing', label: 'Pricing' },
      { path: '/help', label: 'Help center' },
      { path: '/blog', label: 'Blog' },
      { path: '/contact', label: 'Contact' },
    ],
  },
} as const;

/**
 * Text and links of the branded 404 (BrandedNotFound).
 *
 * Not-found boundaries are rendered into the React tree of every route, so
 * this must not read headers() (a dynamic API there once made every
 * marketing page render per request, §35.12.3). The locale comes from the
 * URL instead: `/en/...` 404s get English copy, everything else Turkish.
 */
export default function NotFoundContent({
  detectOnClient = false,
}: {
  /**
   * For app/global-not-found.tsx. That page is prerendered once, without the
   * requested URL, so the server always renders Turkish; reading the path
   * during the first render would make the client disagree with the server
   * HTML (React #418) for /en URLs. Start in Turkish and switch after mount.
   */
  detectOnClient?: boolean;
}) {
  const routerPath = usePathname() ?? '';
  const [clientIsEn, setClientIsEn] = useState(false);
  useEffect(() => {
    if (detectOnClient) setClientIsEn(isEnPath(window.location.pathname));
  }, [detectOnClient]);
  const locale = (detectOnClient ? clientIsEn : isEnPath(routerPath)) ? 'en' : 'tr';
  const copy = COPY[locale];

  return (
    <div className="flex flex-col px-5 pb-12 pt-5 sm:px-10 lg:px-14 lg:pt-8">
      <Link
        href={`/${locale}`}
        aria-label={copy.home}
        className="inline-flex min-h-[44px] items-center gap-2.5 self-start rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-4"
      >
        <BuazeLogo size={32} />
        <span aria-hidden="true" className="text-[22px] font-semibold tracking-[-0.01em]">
          Buaze
        </span>
      </Link>

      <main className="mx-auto flex w-full max-w-[520px] flex-1 flex-col justify-center py-12">
        <h1 className="text-[38px] font-medium leading-[1.08] tracking-[-0.025em] sm:text-[52px]" style={{ textWrap: 'balance' }}>
          {copy.title}
        </h1>
        <p className="mt-5 text-[18px] leading-[1.6] text-[#525252]">{copy.body}</p>
        <Link
          href={`/${locale}`}
          className="mt-8 inline-flex min-h-[54px] items-center self-start rounded-full bg-[#C6F24E] px-7 text-[16px] font-semibold text-[#0A0A0A] transition-colors hover:bg-[#A8D62E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2"
        >
          {copy.back}
        </Link>
        <ul className="mt-12 border-t border-[#0A0A0A]">
          {copy.links.map((link) => (
            <li key={link.path} className="border-b border-[#E4E4E0]">
              <Link
                href={`/${locale}${link.path}`}
                prefetch={false}
                className="block py-3.5 text-[18px] decoration-[#C6F24E] decoration-2 underline-offset-[6px] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]"
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
