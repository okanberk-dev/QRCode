// The screen at the door (CLAUDE.md §68): a tablet left open on this page
// shows a QR code that changes every 30 seconds, and a number pad for staff
// without a phone. The link carries the screen key of the business; the tablet
// then keeps it in a cookie, because everyone at the door can read its address
// bar. Closed or renewed, the page is the same: the tablet has to come back by
// itself.
import { cookies, headers } from 'next/headers';
import { notFound } from 'next/navigation';
import type { Metadata, Viewport } from 'next';
import { clockAt } from '@/lib/attendance';
import { currentScreenCode, screenCookieName } from '@/lib/attendance-door';
import { pickPublicLocale } from '@/lib/public-locale';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { SITE_URL } from '@/lib/site';
import { requestOrigin } from '@/lib/request-origin';
import { ROOT_VIEWPORT } from '@/lib/root-metadata';
import { doorCopy } from '../../_lib/copy';
import { loadDoor } from '../../_lib/door';
import { whereKeyIs } from './screen-door';
import type { ScreenState } from './screen-loop';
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
  const { business, settings } = door;
  const where = whereKeyIs(settings.screenKey, (await cookies()).get(screenCookieName(business.slug))?.value, k);

  const now = new Date();
  const timeZone = resolveDisplayTimeZone();
  let first: ScreenState = { kind: door.open ? 'old' : 'closed' };
  if (door.open && where) {
    const { code, changesAt } = currentScreenCode(business.id, settings.screenKey, now);
    first = { kind: 'code', code, leftMs: changesAt - now.getTime() };
  }
  // On a test server the code must open that server, not the live site.
  const origin = process.env.NODE_ENV === 'production' ? SITE_URL : requestOrigin(head) ?? SITE_URL;
  return (
    <ScreenView
      locale={locale}
      slug={business.slug}
      sentKey={where === 'sent' ? settings.screenKey : null}
      businessName={business.name}
      codeBase={`${origin}/mesai/${business.slug}?t=`}
      first={first}
      serverNow={now.getTime()}
      clock={clockAt(now, timeZone)}
      timeZone={timeZone}
      keypad={settings.keypad}
    />
  );
}
