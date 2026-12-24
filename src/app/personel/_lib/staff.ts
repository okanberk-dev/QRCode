/**
 * Who is looking at the staff panel (CLAUDE.md §69). Server only.
 *
 * The session cookie is sent to /personel and nowhere else, so the handlers
 * live under /personel/api. Its first token is the workplace that is open;
 * the others are workplaces this phone is signed in to as well.
 */
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { pickPublicLocale, type PublicLocale } from '@/lib/public-locale';
import { loadStaffSessions, readStaffTokens, type StaffSession } from '@/lib/staff-account';

export const STAFF_COOKIE = 'buaze_staff';
export const STAFF_LANG_COOKIE = 'buaze_staff_lang';
export const STAFF_PATH = '/personel';

export const readStaffPhone = cache(async (): Promise<{ tokens: string[]; sessions: StaffSession[]; active: StaffSession | null }> => {
  const tokens = readStaffTokens((await cookies()).get(STAFF_COOKIE)?.value);
  const sessions = await loadStaffSessions(tokens);
  return { tokens, sessions, active: sessions[0] ?? null };
});

/** The signed-in person; everybody else goes to the sign-in page. */
export async function requireStaff(): Promise<StaffSession> {
  const { active } = await readStaffPhone();
  if (!active) redirect(`${STAFF_PATH}/giris`);
  return active;
}

/** The language somebody chose here, else the browser's. */
export const readStaffLocale = cache(async (): Promise<PublicLocale> => {
  const [jar, head] = await Promise.all([cookies(), headers()]);
  return pickPublicLocale(jar.get(STAFF_LANG_COOKIE)?.value, head.get('accept-language'));
});
