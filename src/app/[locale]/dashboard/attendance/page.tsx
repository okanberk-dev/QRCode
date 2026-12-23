// Staff hours (CLAUDE.md §68). The state is in the address
// (`?restaurantId&tab&period&day`); every tab is read here on the server, the
// client saves through the API and asks for this page again.
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import type { Locale } from '@/lib/translations';
import { verifyJwt, isAdminRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { actorFromUserPayload, getScopedRestaurantIdsForUserPayload } from '@/lib/panel-access';
import { resolveActiveRestaurantId } from '@/lib/active-business';
import { canManageAttendance } from '@/lib/attendance-server';
import { loadAttendancePage, readAttendanceQuery } from '@/lib/attendance-page';
import AttendanceClient from './_components/AttendanceClient';
import { COPY } from './_components/attendance-copy';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: COPY[locale === 'en' ? 'en' : 'tr'].title, robots: { index: false, follow: false } };
}

interface PageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function AttendancePage({ params, searchParams }: PageProps) {
  const { locale: localeParam } = await params;
  const locale: Locale = localeParam === 'en' ? 'en' : 'tr';
  const raw = await searchParams;
  const one = (key: string) => (typeof raw[key] === 'string' ? raw[key] : undefined);
  const next = `/${locale}/auth/login?next=/${locale}/dashboard/attendance`;

  const token = (await cookies()).get('user_token')?.value;
  if (!token) redirect(next);
  const payload = await verifyJwt(token);
  if (!payload || typeof payload.userId !== 'string') redirect(next);
  if (isAdminRole(typeof payload.role === 'string' ? payload.role : '')) redirect(next);

  const tokenPayload = { userId: payload.userId, role: payload.role, email: payload.email };
  const scopedIds = await getScopedRestaurantIdsForUserPayload(tokenPayload);
  const restaurants = await prisma.restaurant.findMany({
    where: { id: { in: scopedIds }, isActive: true },
    select: { id: true, name: true },
    orderBy: { createdAt: 'asc' },
  });
  const activeId = resolveActiveRestaurantId({
    restaurants,
    queryRestaurantId: one('restaurantId') ?? one('restaurant'),
    storedRestaurantId: null,
  });
  const allowed = activeId ? await canManageAttendance(actorFromUserPayload(tokenPayload), activeId) : false;
  const query = readAttendanceQuery({ tab: one('tab'), period: one('period'), day: one('day') });
  let data = activeId && allowed ? await loadAttendancePage(activeId, query) : null;
  // Module off: the page is the notice and the download of past months.
  if (activeId && data && !data.moduleEnabled && data.settings) {
    data = await loadAttendancePage(activeId, { tab: 'report', period: 'month', day: query.day });
    // Set up but never used: there is nothing to keep or to download.
    const anyone = await prisma.staffMember.findFirst({ where: { restaurantId: activeId }, select: { id: true } });
    if (data && !anyone) data = { ...data, report: null };
  }

  return <AttendanceClient locale={locale} restaurants={restaurants} activeId={activeId} allowed={allowed} data={data} />;
}
