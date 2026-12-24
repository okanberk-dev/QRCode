/**
 * Mails of the staff panel (CLAUDE.md §69): who gets one and how often. The
 * addresses are typed by businesses, so there is a limit for each address and
 * each business whatever they are used for. Server only.
 */
import { createHash } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { rateLimit } from '@/lib/rate-limit';
import { SITE_URL } from '@/lib/site';
import { clockText } from '@/lib/attendance';
import { weeklyReportEmail } from '@/lib/attendance-weekly';
import { sendStaffPanelEmail } from '@/lib/email';
import { isValidEmail } from '@/lib/validations';
import { peopleForReset, staffPanelUrl, type StaffInvitation } from '@/lib/staff-account';
import type { DecidedRequest } from '@/lib/staff-requests';
import type { RequestView } from '@/lib/staff-request-rules';

const DAY = 86_400_000;
type MailLocale = 'tr' | 'en';

const localeOf = (value: string | null | undefined): MailLocale => (value === 'en' ? 'en' : 'tr');

/** Never the address itself in a counter's name. */
const keyOf = (email: string): string => createHash('sha256').update(email).digest('hex').slice(0, 24);

async function within(limits: readonly [key: string, max: number, windowMs: number][]): Promise<boolean> {
  for (const [key, max, windowMs] of limits) if (!(await rateLimit(`staff-mail:${key}`, max, windowMs)).allowed) return false;
  return true;
}

/** Invites by mail. `TOO_MANY` protects whoever owns the address, `NOT_SENT` says that the mail service refused. */
export async function mailInvitation(invitation: StaffInvitation, locale: MailLocale): Promise<'SENT' | 'TOO_MANY' | 'NOT_SENT'> {
  const { person, business, url } = invitation;
  if (!person.email) return 'NOT_SENT';
  const allowed = await within([
    [`invite:${person.id}`, 4, DAY],
    [`to:${keyOf(person.email)}`, 6, DAY],
    [`business:${business.id}`, 150, DAY],
  ]);
  if (!allowed) return 'TOO_MANY';
  const row = await prisma.restaurant.findUnique({ where: { id: business.id }, select: { notificationEmail: true } });
  const replyTo = row?.notificationEmail && isValidEmail(row.notificationEmail) ? row.notificationEmail : undefined;
  const sent = await sendStaffPanelEmail({
    template: 'staff-invite',
    to: person.email,
    locale,
    replyTo,
    restaurantId: business.id,
    params: { name: person.name, business: business.name, code: person.code, url },
  });
  return sent ? 'SENT' : 'NOT_SENT';
}

/** "Şifremi unuttum". Says nothing about whether the address is known. */
export async function mailNewPassword(email: string, locale: MailLocale): Promise<void> {
  if (!(await within([[`reset:${keyOf(email)}`, 3, 3_600_000], [`to:${keyOf(email)}`, 6, DAY]]))) return;
  const people = await peopleForReset(email);
  if (people.length > 0) await sendStaffPanelEmail({ template: 'staff-reset', to: email, locale, params: { people } });
}

/** Tells the business that somebody asks for something, unless it turned these mails off. */
export async function mailRequest(restaurantId: string, staff: { id: string; name: string }, request: RequestView): Promise<void> {
  const business = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    select: { name: true, notificationEmail: true, attendanceSettings: { select: { requestMails: true } }, user: { select: { email: true, locale: true } } },
  });
  const to = business && weeklyReportEmail(business);
  if (!business || !to || !business.attendanceSettings?.requestMails) return;
  // Somebody who sends ten corrections in a row writes one or two mails, the rest waits in the panel.
  if (!(await within([[`request:${staff.id}`, 4, DAY], [`requests:${restaurantId}`, 40, DAY]]))) return;
  const locale = localeOf(business.user?.locale);
  await sendStaffPanelEmail({
    template: 'staff-request',
    to,
    locale,
    restaurantId,
    params: {
      name: staff.name,
      business: business.name,
      kind: request.kind,
      from: request.from,
      to: request.to,
      times: request.start === null ? null : [request.start, request.end].flatMap((minute) => (minute === null ? [] : clockText(minute))).join(' – '),
      url: `${SITE_URL}/${locale}/dashboard/attendance?restaurantId=${restaurantId}&tab=today#istekler`,
    },
  });
}

/** Tells the person what was decided, when the business has their address. */
export async function mailAnswer(business: { id: string; name: string }, { request, staff }: DecidedRequest, locale: MailLocale): Promise<void> {
  if (!staff.email || !(await within([[`answer:${staff.id}`, 10, DAY]]))) return;
  await sendStaffPanelEmail({
    template: 'staff-answer',
    to: staff.email,
    locale,
    restaurantId: business.id,
    params: { name: staff.name, business: business.name, kind: request.kind, from: request.from, to: request.to, approved: request.status === 'approved', answer: request.answer, url: staffPanelUrl(request.kind === 'time' ? '/saatler' : '/plan') },
  });
}
