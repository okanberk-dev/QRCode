// The screen at the door (CLAUDE.md §68): a tablet left open on this page
// shows a QR code that changes every 30 seconds, and a number pad for staff
// without a phone. The link carries the screen key of the business.
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import type { Metadata, Viewport } from 'next';
import { clockAt } from '@/lib/attendance';
import { currentScreenCode, isDoorKey, sameSecret } from '@/lib/attendance-door';
import { pickPublicLocale } from '@/lib/public-locale';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { SITE_URL } from '@/lib/site';
import { requestOrigin } from '@/lib/request-origin';
import { ROOT_VIEWPORT } from '@/lib/root-metadata';
import { doorCopy } from '../../_lib/copy';
import { loadDoor } from '../../_lib/door';
import ScreenView from './ScreenView';

export const dynamic = 'force-dynamic';

export const viewport: Viewport = { ...ROOT_VIEWPORT, themeColor: '#111110' };

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ k?: string; lang?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const door = await loadDoor((await params).slug);
  return { title: { absolute: door ? doorCopy('tr').screenHtmlTitle(door.business.name) : 'Buaze' } };
}

export default async function DoorScreenPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const { k, lang } = await searchParams;
  const door = await loadDoor(slug);
  if (!door) notFound();
  const head = await headers();
  const locale = pickPublicLocale(lang, head.get('accept-language'));
  const t = doorCopy(locale);
  const { business, settings } = door;
  const valid = isDoorKey(k) && sameSecret(k, settings.screenKey);

  if (!valid || !door.open) {
    return (
      <div className="ms-page ms-screen" lang={locale}>
        <span />
        <main className="mx-auto grid max-w-[640px] content-center gap-4 px-8 text-center">
          <h1 className="text-[clamp(28px,5vmin,48px)] leading-[1.15]">{valid ? t.closedTitle : t.screenOldTitle}</h1>
          <p className="text-[clamp(16px,2.6vmin,24px)] leading-[1.5] text-white/70">{valid ? t.closedLead : t.screenOldLead}</p>
        </main>
        <span />
      </div>
    );
  }

  const now = new Date();
  const timeZone = resolveDisplayTimeZone();
  const { code, changesAt } = currentScreenCode(business.id, settings.screenKey, now);
  // On a test server the code must open that server, not the live site.
  const origin = process.env.NODE_ENV === 'production' ? SITE_URL : requestOrigin(head) ?? SITE_URL;
  return (
    <ScreenView
      locale={locale}
      slug={business.slug}
      screenKey={settings.screenKey}
      businessName={business.name}
      codeBase={`${origin}/mesai/${business.slug}?t=`}
      code={code}
      leftMs={changesAt - now.getTime()}
      serverNow={now.getTime()}
      clock={clockAt(now, timeZone)}
      timeZone={timeZone}
      keypad={settings.keypad}
    />
  );
}
