// The business answers a request of its staff (CLAUDE.md §69).
import { NextResponse, after } from 'next/server';
import { z } from 'zod';
import { attendanceRoute, readBody, whoClicked } from '@/lib/attendance-gate';
import { cleanNote } from '@/lib/attendance';
import { REQUEST_LIMITS } from '@/lib/staff-request-rules';
import { decideStaffRequest } from '@/lib/staff-requests';
import { mailAnswer } from '@/lib/staff-mails';

export const dynamic = 'force-dynamic';

const Minute = z.number().int().min(-1440).max(2879);
const Body = z
  .object({
    approve: z.boolean(),
    answer: z.string().max(REQUEST_LIMITS.answerMax).nullable(),
    /** The record as it stood next to the request; null when there was none. */
    seen: z.object({ start: Minute, end: Minute.nullable() }).strict().nullable(),
    lang: z.enum(['tr', 'en']),
  })
  .strict();

export const POST = attendanceRoute<{ id: string; requestId: string }>({ name: 'request', perMinute: 60, change: true }, async ({ req, params, actor, business, audit }) => {
  const { approve, answer, seen, lang } = await readBody(req, Body);
  const decided = await decideStaffRequest(business.id, params.requestId, { approve, answer: cleanNote(answer), seen }, whoClicked(actor).id);
  const { request, staff } = decided;
  // Whether somebody was ill is health data: the log only knows about days off.
  await audit('request', {
    staffId: staff.id,
    staffName: staff.name,
    kind: request.kind === 'time' ? 'time' : 'days',
    day: request.from,
    ...(request.to !== request.from ? { until: request.to } : {}),
    approved: approve,
  });
  after(() => mailAnswer(business, decided, lang).catch(() => undefined));
  return NextResponse.json({ status: request.status });
});
