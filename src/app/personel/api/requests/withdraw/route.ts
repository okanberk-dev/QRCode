// Takes a request back while nobody has answered it.
import { z } from 'zod';
import { withdrawStaffRequest } from '@/lib/staff-requests';
import { staffRoute } from '../../../_lib/route';

export const dynamic = 'force-dynamic';

const Body = z.object({ id: z.string().max(40) }).strict();

export const POST = staffRoute({ name: 'withdraw', perMinute: 30 }, Body, async ({ body, me }) => withdrawStaffRequest(me.staffId, body.id));
