// The button of an invitation or a reset link (CLAUDE.md §69). Only this
// uses the link up: mail and chat programs open addresses, they do not tap.
import { z } from 'zod';
import { acceptStaffLink } from '@/lib/staff-account';
import { openRoute, signedIn } from '../../_lib/route';

export const dynamic = 'force-dynamic';

const Body = z.object({ token: z.string().max(400), password: z.string().max(200).nullable() }).strict();

export const POST = openRoute({ name: 'join', perMinute: 20 }, Body, async ({ req, body, tokens }) =>
  signedIn(req, tokens, [await acceptStaffLink({ token: body.token, password: body.password, tokens, userAgent: req.headers.get('user-agent') })]),
);
