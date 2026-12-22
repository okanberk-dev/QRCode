// Where the door is (CLAUDE.md §68): the owner opens this on their own phone
// at the door, from the panel (a QR code on the computer) or from the staff
// page while signed in. The link names who asked for it and lasts 30 minutes.
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { readPlacePass } from '@/lib/attendance-door';
import { pickPublicLocale } from '@/lib/public-locale';
import { doorCopy } from '../../_lib/copy';
import { loadDoor } from '../../_lib/door';
import PlaceView from './PlaceView';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ s?: string; lang?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const door = await loadDoor((await params).slug);
  return { title: { absolute: door ? doorCopy('tr').placeHtmlTitle(door.business.name) : 'Buaze' } };
}

export default async function DoorPlacePage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const { s, lang } = await searchParams;
  const door = await loadDoor(slug);
  if (!door) notFound();
  const locale = pickPublicLocale(lang, (await headers()).get('accept-language'));
  const valid = readPlacePass(door.business.id, s, new Date()) !== null;
  return <PlaceView locale={locale} slug={door.business.slug} businessName={door.business.name} pass={valid ? s! : null} />;
}
