// "Şifremi unuttum" (CLAUDE.md §69): always the same answer, known or not.
import { after } from 'next/server';
import { z } from 'zod';
import { staffEmail } from '@/lib/staff-access';
import { mailNewPassword } from '@/lib/staff-mails';
import { StaffInputError, openRoute } from '../../_lib/route';

export const dynamic = 'force-dynamic';

const Body = z.object({ email: z.string().max(254), lang: z.enum(['tr', 'en']) }).strict();

export const POST = openRoute({ name: 'forgot', perMinute: 10 }, Body, async ({ body }) => {
  const email = staffEmail(body.email);
  if (!email) throw new StaffInputError('INVALID_EMAIL');
  after(() => mailNewPassword(email, body.lang).catch((err) => console.error('[staff] reset mail failed', { error: err instanceof Error ? err.name : 'unknown' })));
});
