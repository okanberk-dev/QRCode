import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import BuazeLogo from '@/components/marketing/BuazeLogo';

/**
 * Shared look of the sign-in, sign-up and password pages: the form on the
 * left, one picture of the product on the right (from 1024 px). No hooks, so
 * both the server pages and the client sign-in switcher use it. These pages
 * do not load the marketing stylesheet; class strings only.
 */
export const LABEL = 'mb-2 block text-[15px] font-medium leading-[1.4] text-[#0A0A0A]';

export const FIELD =
  'min-h-[54px] w-full rounded-[16px] border border-[#D4D4D4] bg-white px-4 text-[16px] text-[#0A0A0A] outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-[#8A8A8A] hover:border-[#A3A3A3] focus:border-[#0A0A0A] focus:shadow-[0_0_0_3px_#C6F24E] disabled:opacity-60 motion-reduce:transition-none';

const BUTTON =
  'inline-flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-full px-6 text-[16px] font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none';

export const BUTTON_DARK = `${BUTTON} bg-[#0A0A0A] text-white hover:bg-[#262626]`;
export const BUTTON_LINE = `${BUTTON} border border-[#D4D4D4] bg-white text-[#0A0A0A] hover:border-[#0A0A0A]`;

export const TEXT_LINK =
  'rounded-sm font-medium text-[#0A0A0A] underline decoration-[#C6F24E] decoration-2 underline-offset-4 transition-colors hover:decoration-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]';

export const CHECKBOX = 'mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[#0A0A0A]';

/** Neutral note inside a form (what to do next, what was sent where). */
export const NOTE = 'rounded-[20px] bg-[#F5F5F3] px-5 py-4 text-[15px] leading-[1.6] text-[#525252]';

export interface AuthPhoto {
  src: string;
  alt: string;
  title: string;
  text: string;
}

export function AuthLogo({ locale, logoUrl }: { locale: string; logoUrl?: string | null }) {
  return (
    <Link
      href={`/${locale}`}
      aria-label={locale === 'tr' ? 'Buaze ana sayfa' : 'Buaze home'}
      className="inline-flex min-h-[44px] items-center gap-2.5 self-start rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-4"
    >
      <BuazeLogo size={32} imageUrl={logoUrl} />
      <span aria-hidden="true" className="text-[22px] font-semibold tracking-[-0.01em] text-[#0A0A0A]">
        Buaze
      </span>
    </Link>
  );
}

export function AuthTitle({ title, lead }: { title: string; lead?: ReactNode }) {
  return (
    <header>
      <h1 className="text-[36px] font-medium leading-[1.1] tracking-[-0.025em] text-[#0A0A0A] sm:text-[44px]" style={{ textWrap: 'balance' }}>
        {title}
      </h1>
      {lead ? <p className="mt-4 text-[17px] leading-[1.6] text-[#525252]">{lead}</p> : null}
    </header>
  );
}

/** Full-height picture with one sentence on it. */
export function AuthPhotoPanel({ photo }: { photo: AuthPhoto }) {
  return (
    <figure className="relative h-full overflow-hidden rounded-[36px] bg-[#100D0A]">
      {/* Lower edge first: the subject stands above the sentence. */}
      <Image src={photo.src} alt={photo.alt} fill priority sizes="(max-width: 1023px) 1px, 50vw" className="object-cover object-[50%_100%]" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/80 via-black/40 to-transparent" />
      <figcaption className="absolute inset-x-0 bottom-0 p-10 text-white xl:p-14">
        <span
          className="block max-w-[520px] text-[32px] font-medium leading-[1.15] tracking-[-0.02em] xl:text-[38px]"
          style={{ fontFamily: 'var(--font-heading)', textWrap: 'balance' }}
        >
          {photo.title}
        </span>
        <span className="mt-4 block max-w-[480px] text-[17px] leading-[1.6] text-white/85">{photo.text}</span>
      </figcaption>
    </figure>
  );
}

export function AuthSplit({
  logo,
  aside,
  children,
}: {
  logo: ReactNode;
  aside: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-white font-sans text-[#0A0A0A] lg:grid lg:grid-cols-2">
      <div className="flex min-h-dvh flex-col px-5 pb-8 pt-5 sm:px-10 lg:px-14 lg:pt-8">
        {logo}
        <main id="main-content" className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center pb-10 pt-10 lg:pb-16">
          {children}
        </main>
      </div>
      <aside className="hidden p-4 lg:block">
        <div className="sticky top-4 h-[calc(100dvh-32px)]">{aside}</div>
      </aside>
    </div>
  );
}

export function GoogleIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3a12 12 0 1 1-3.3-12.9l5.7-5.7A20 20 0 1 0 44 24c0-1.2-.1-2.4-.4-3.5Z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8A12 12 0 0 1 24 12c3 0 5.8 1.1 8 3l5.7-5.7A20 20 0 0 0 6.3 14.7Z" />
      <path fill="#4CAF50" d="M24 44a20 20 0 0 0 13.5-5.2l-6.2-5.3A12 12 0 0 1 12.7 28l-6.6 5.1A20 20 0 0 0 24 44Z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3a12 12 0 0 1-4.1 5.5l6.2 5.3A19.4 19.4 0 0 0 44 24c0-1.2-.1-2.4-.4-3.5Z" />
    </svg>
  );
}

/** "or" between the Google button and the e-mail form. */
export function OrDivider({ locale }: { locale: string }) {
  return (
    <div className="my-1 flex items-center gap-4 text-[15px] text-[#6B6B6B]">
      <span className="h-px flex-1 bg-[#E4E4E0]" />
      {locale === 'tr' ? 'veya' : 'or'}
      <span className="h-px flex-1 bg-[#E4E4E0]" />
    </div>
  );
}
