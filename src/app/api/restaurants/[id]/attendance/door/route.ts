// A new secret for the printed code or the door screen (CLAUDE.md §68).
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { attendanceRoute, readBody } from '@/lib/attendance-gate';
import { toPanelSettings } from '@/lib/attendance-page';
import { renewDoorKey } from '@/lib/attendance-server';

export const dynamic = 'force-dynamic';

const Body = z.object({ which: z.enum(['door', 'screen']) }).strict();

export const POST = attendanceRoute<{ id: string }>({ name: 'door', perMinute: 10, change: true }, async ({ req, business, audit }) => {
  const { which } = await readBody(req, Body);
  const settings = await renewDoorKey(business.id, which);
  await audit('door_renew', { which });
  return NextResponse.json({ settings: toPanelSettings(business.slug, settings) });
});
