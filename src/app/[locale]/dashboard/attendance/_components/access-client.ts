// Requests of the staff panel's owner side (CLAUDE.md §69): each hands one
// person a way in, or asks where they stand.
import type { PanelLocale, PanelStaff } from '@/lib/attendance-panel';
import type { StaffAccess } from '@/lib/staff-access';
import { SITE_URL } from '@/lib/site';
import { staffPhoneText } from '@/lib/attendance-phone';
import type { WayIn } from '@/lib/staff-words';
import { attendanceRequest } from './attendance-client';

export type AccessPerson = Pick<PanelStaff, 'id' | 'name' | 'title' | 'phone' | 'email' | 'code'>;

export interface SignedInPhone {
  id: string;
  label: string | null;
  signedInAt: string;
  lastSeenAt: string;
}

type Change =
  | { do: 'mail'; lang: PanelLocale }
  | { do: 'link' }
  | { do: 'sent' }
  | { do: 'qr' }
  | { do: 'password'; password?: string }
  | { do: 'close' }
  | { do: 'signout'; phone: string };

interface Answers {
  mail: { sentTo: string };
  link: { url: string; expiresAt: string };
  sent: object;
  qr: { url: string; expiresAt: string };
  /** Both sign every phone out. */
  password: { password: string; phones: SignedInPhone[] };
  close: { phones: SignedInPhone[] };
  signout: { phones: SignedInPhone[] };
}

export function changeAccess<C extends Change>(restaurantId: string, staffId: string, body: C): Promise<Answers[C['do']] & { access: StaffAccess }> {
  return attendanceRequest(restaurantId, `staff/${staffId}/access`, { method: 'POST', body });
}

export function readAccess(restaurantId: string, staffId: string): Promise<{ access: StaffAccess; phones: SignedInPhone[] }> {
  return attendanceRequest(restaurantId, `staff/${staffId}/access`, { method: 'GET' });
}

/** The sign-in page with the business filled in, so the number for the door is enough to say who one is. */
export const signInUrl = (slug: string): string => `${SITE_URL}/personel/giris?i=${slug}`;

/** What somebody types next to their password: what they know by heart first. */
export const signInName = (person: Pick<AccessPerson, 'phone' | 'email' | 'code'>): string =>
  person.phone ? staffPhoneText(person.phone) : (person.email ?? person.code);

export const passwordWay = (person: AccessPerson, slug: string, password: string): Extract<WayIn, { kind: 'password' }> => ({
  kind: 'password',
  url: signInUrl(slug),
  who: signInName(person),
  password,
});
