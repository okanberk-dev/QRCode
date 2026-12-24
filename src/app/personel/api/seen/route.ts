// The page was really looked at (sent by the page itself, not by a prefetch):
// new days of the plan and answers stop being new.
import { z } from 'zod';
import { markPlanSeen } from '@/lib/staff-panel-data';
import { markAnswersSeen } from '@/lib/staff-requests';
import { staffRoute } from '../../_lib/route';

export const dynamic = 'force-dynamic';

const Body = z.object({ plan: z.boolean(), answers: z.boolean() }).strict();

export const POST = staffRoute({ name: 'seen', perMinute: 60 }, Body, async ({ body, me }) => {
  await Promise.all([body.plan ? markPlanSeen(me.staffId) : null, body.answers ? markAnswersSeen(me.staffId) : null]);
});
