// A staff member's page (CLAUDE.md §68): opened by the QR code or the NFC tag
// at the door (`?k=` printed or on the tag, `?t=` from the door screen).
// Reading it changes nothing; the record is made by the button. `?p=` carries the running pass over a
// change of language: the same pass, never a longer one. Not indexed, no
// referrer, no analytics.
import { cookies, headers } from 'next/headers';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { clockAt } from '@/lib/attendance';
import { DOOR_PASS_MS, doorPassLeft, issueDoorPass, issuePlacePass, phoneCookieName } from '@/lib/attendance-door';
import { whoClicked } from '@/lib/attendance-gate';
import { placeToCheck } from '@/lib/attendance-server';
import { pickPublicLocale } from '@/lib/public-locale';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { doorCopy } from '../_lib/copy';
import { findDoorManager, findKnownPhone, loadDoor, loadDoorPerson, readDoorCode } from '../_lib/door';
import DoorView, { type DoorProblem } from './DoorView';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Partial<Record<'k' | 't' | 'p' | 'via' | 'lang', string | string[]>>>;
}

const one = (value: string | string[] | undefined): string | undefined => (Array.isArray(value) ? value[0] : value);

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const door = await loadDoor((await params).slug);
  return { title: { absolute: door ? doorCopy('tr').htmlTitle(door.business.name) : 'Buaze' }, formatDetection: { telephone: false } };
}

export default async function StaffDoorPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = await searchParams;
  const door = await loadDoor(slug);
  if (!door) notFound();
  const locale = pickPublicLocale(one(query.lang), (await headers()).get('accept-language'));
  const now = new Date();
  const timeZone = resolveDisplayTimeZone();

  const kept = one(query.p);
  const keptMs = kept ? doorPassLeft(door.business.id, kept, now) : 0;
  const verdict = kept !== undefined ? (keptMs > 0 ? 'ok' : 'expired') : readDoorCode(door, { k: one(query.k), t: one(query.t) }, now);
  const pass = door.open && verdict === 'ok' ? (keptMs > 0 ? kept! : issueDoorPass(door.business.id, now)) : null;
  const problem: DoorProblem | null = !door.open ? 'closed' : verdict === 'ok' ? null : verdict;

  const [phone, manager] = await Promise.all([
    findKnownPhone(door, (await cookies()).get(phoneCookieName(slug))?.value),
    // Without a code too: the pass may still be in this tab (back from saving the door's place).
    door.open ? findDoorManager(door) : null,
  ]);
  const person = phone ? await loadDoorPerson(door, phone, now, locale) : null;

  return (
    <DoorView
      slug={door.business.slug}
      locale={locale}
      businessName={door.business.name}
      serverNow={now.getTime()}
      clock={clockAt(now, timeZone)}
      dateLabel={new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'tr-TR', {
        timeZone,
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }).format(now)}
      timeZone={timeZone}
      pass={pass}
      via={one(query.via) === 'nfc' ? 'nfc' : 'qr'}
      passMs={keptMs > 0 ? keptMs : DOOR_PASS_MS}
      problem={problem}
      person={person}
      geoCheck={placeToCheck(door.settings) !== null}
      manager={
        manager
          ? {
              placeSaved: door.settings.place !== null,
              placeHref: `/mesai/${door.business.slug}/konum?s=${issuePlacePass(door.business.id, whoClicked(manager), now)}`,
              panelHref: manager.source === 'admin' ? `/admin/restaurants/${door.business.id}` : `/${locale}/dashboard/attendance?restaurantId=${door.business.id}`,
            }
          : null
      }
    />
  );
}
