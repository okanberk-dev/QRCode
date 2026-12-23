// Where the door is (CLAUDE.md §68): POST makes a link for the owner's
// phone, GET tells the waiting computer that the phone saved it, PUT saves
// it when the panel itself runs on the phone.
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { PLACE_MAX_ACCURACY_M } from '@/lib/attendance';
import { PLACE_PASS_MS, issuePlacePass } from '@/lib/attendance-door';
import { attendanceRoute, readBody, whoClicked } from '@/lib/attendance-gate';
import { toPanelSettings } from '@/lib/attendance-page';
import { AttendanceError, loadAttendanceSettings, placeUrl, saveDoorPlace } from '@/lib/attendance-server';
import { withServerTiming } from '@/lib/server-timing';

export const dynamic = 'force-dynamic';

const LinkBody = z.object({}).strict();
const PlaceBody = z
  .object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(PLACE_MAX_ACCURACY_M),
  })
  .strict();

export const GET = withServerTiming(
  attendanceRoute<{ id: string }>({ name: 'place-read', perMinute: 60, change: false }, async ({ business }) => {
    const settings = await loadAttendanceSettings(business.id);
    return NextResponse.json({ place: settings ? toPanelSettings(business.slug, settings).place : null });
  }),
);

export const POST = attendanceRoute<{ id: string }>({ name: 'place-link', perMinute: 20, change: true }, async ({ req, actor, business }) => {
  await readBody(req, LinkBody);
  if (!(await loadAttendanceSettings(business.id))) throw new AttendanceError('NOT_SET_UP');
  const pass = issuePlacePass(business.id, whoClicked(actor), new Date());
  return NextResponse.json({ url: placeUrl(business.slug, pass), minutes: PLACE_PASS_MS / 60_000 });
});

export const PUT = attendanceRoute<{ id: string }>({ name: 'place', perMinute: 20, change: true }, async ({ req, business, audit }) => {
  const place = await readBody(req, PlaceBody);
  const settings = await saveDoorPlace(business.id, place);
  await audit('place', { accuracy: Math.round(place.accuracy) });
  return NextResponse.json({ settings: toPanelSettings(business.slug, settings) });
});
