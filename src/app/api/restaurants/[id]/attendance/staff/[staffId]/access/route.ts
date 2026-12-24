// How one staff member gets into their own panel (CLAUDE.md §69): a link by
// mail, a link for WhatsApp or a code on the screen, a password from the
// business, signed-in phones.
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { attendanceRoute, readBody, AttendanceInputError } from '@/lib/attendance-gate';
import { AttendanceError } from '@/lib/attendance-server';
import { prisma } from '@/lib/prisma';
import {
  closeStaffAccess,
  giveStaffPassword,
  inviteStaff,
  listStaffPhones,
  loadStaffAccess,
  markInvited,
  newStaffPassword,
  signOutStaffPhone,
} from '@/lib/staff-account';
import { mailInvitation } from '@/lib/staff-mails';

export const dynamic = 'force-dynamic';

type Params = { id: string; staffId: string };

const Body = z.union([
  /** The invitation by mail, in the language of the panel. */
  z.object({ do: z.literal('mail'), lang: z.enum(['tr', 'en']) }).strict(),
  /** A link the owner sends themselves; nothing counts as sent yet. */
  z.object({ do: z.literal('link') }).strict(),
  /** They opened WhatsApp with it, or copied it. */
  z.object({ do: z.literal('sent') }).strict(),
  /** A code to scan from this screen, a quarter of an hour. */
  z.object({ do: z.literal('qr') }).strict(),
  /** Without one, the server makes it. */
  z.object({ do: z.literal('password'), password: z.string().max(200).optional() }).strict(),
  z.object({ do: z.literal('close') }).strict(),
  z.object({ do: z.literal('signout'), phone: z.string().min(1).max(64) }).strict(),
]);

async function findPerson(restaurantId: string, staffId: string) {
  const person = await prisma.staffMember.findFirst({ where: { id: staffId, restaurantId }, select: { id: true, name: true } });
  if (!person) throw new AttendanceError('NOT_FOUND');
  return person;
}

const accessOf = async (restaurantId: string, staffId: string) => (await loadStaffAccess(restaurantId, new Date(), [staffId])).get(staffId);

const phonesOf = async (staffId: string) =>
  (await listStaffPhones(staffId)).map(({ id, label, signedInAt, lastSeenAt }) => ({ id, label, signedInAt: signedInAt.toISOString(), lastSeenAt: lastSeenAt.toISOString() }));

export const GET = attendanceRoute<Params>({ name: 'staff-access', perMinute: 120, change: false }, async ({ params, business }) => {
  const person = await findPerson(business.id, params.staffId);
  const [access, phones] = await Promise.all([accessOf(business.id, person.id), phonesOf(person.id)]);
  return NextResponse.json({ access, phones });
});

// Adding fifty people hands out fifty invitations, one request each.
export const POST = attendanceRoute<Params>({ name: 'staff-access-change', perMinute: 180, change: true }, async ({ req, params, business, audit }) => {
  const body = await readBody(req, Body);
  const person = await findPerson(business.id, params.staffId);
  const log = (what: string) => audit('staff_access', { staffId: person.id, staffName: person.name, what });
  const answer = async (data: Record<string, unknown> = {}) => NextResponse.json({ ...data, access: await accessOf(business.id, person.id) });

  switch (body.do) {
    case 'mail': {
      const invitation = await inviteStaff(business.id, person.id, 'mail');
      const result = await mailInvitation(invitation, body.lang);
      if (result !== 'SENT') throw new AttendanceInputError(result === 'TOO_MANY' ? 'TOO_MANY_MAILS' : 'MAIL_NOT_SENT');
      await markInvited(business.id, person.id, 'mail');
      await log('mail');
      return answer({ sentTo: invitation.person.email });
    }
    case 'link':
    case 'qr': {
      const { url, expiresAt } = await inviteStaff(business.id, person.id, body.do);
      if (body.do === 'qr') await log('qr');
      return answer({ url, expiresAt: expiresAt.toISOString() });
    }
    case 'sent':
      await markInvited(business.id, person.id, 'link');
      await log('link');
      return answer();
    case 'password': {
      const password = body.password?.trim() || newStaffPassword();
      await giveStaffPassword(business.id, person.id, password);
      await log('password');
      return answer({ password, phones: await phonesOf(person.id) });
    }
    case 'close':
      await closeStaffAccess(business.id, person.id);
      await log('close');
      return answer({ phones: await phonesOf(person.id) });
    case 'signout':
      await signOutStaffPhone(person.id, body.phone);
      await log('signout');
      return answer({ phones: await phonesOf(person.id) });
  }
});
