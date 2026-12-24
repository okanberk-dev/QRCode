import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import type { Locale } from '@/lib/translations';
import { EmptyState, PageHeader } from '@/components/ui';
import { resolveDisplayTimeZone } from '@/lib/timezone';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === 'tr' ? 'Duyurular' : 'Announcements',
    robots: { index: false, follow: false },
  };
}

export const dynamic = 'force-dynamic';

export default async function OwnerAnnouncementsPage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  const isTr = locale === 'tr';

  // The dashboard layout already gates this segment (owner session, or an
  // admin viewing owner pages with admin_token only). Announcements are not
  // user-specific, so this defensive check only bounces visitors without
  // any panel cookie — it used to send admin-only sessions to the owner
  // login page.
  const cookieStore = await cookies();
  const userToken = cookieStore.get('user_token')?.value;
  const adminToken = cookieStore.get('admin_token')?.value;
  if (!userToken && !adminToken) redirect(`/${locale}/auth/login`);

  // Tenant-scope: show platform announcements targeting this user's locale
  // or "all". Read-only — owners can't author. Author UI lives in /admin.
  let announcements: Array<{
    id: string;
    title: string;
    message: string;
    severity: string;
    locale: string;
    startDate: Date | null;
    endDate: Date | null;
    createdAt: Date;
    status: string;
  }> = [];
  try {
    const now = new Date();
    announcements = await prisma.announcement.findMany({
      where: {
        status: 'published',
        OR: [{ locale }, { locale: 'all' }],
        AND: [
          { OR: [{ startDate: null }, { startDate: { lte: now } }] },
          { OR: [{ endDate: null }, { endDate: { gte: now } }] },
        ],
      },
      orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
      take: 30,
    });
  } catch {
    // Table not yet pushed in preview deploys (CLAUDE.md §19 resilience pattern).
  }

  // Only the two levels that ask for attention are named; news needs no label.
  const severity = (level: string): { text: string; className: string } | null => {
    if (level === 'critical' || level === 'danger')
      return { text: isTr ? 'Acil' : 'Urgent', className: 'text-pn-negative' };
    if (level === 'warning' || level === 'warn')
      return { text: isTr ? 'Önemli' : 'Important', className: 'text-pn-warn' };
    return null;
  };
  // The server renders in UTC: pin the business time zone (CLAUDE.md §46).
  const day = new Intl.DateTimeFormat(isTr ? 'tr-TR' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: resolveDisplayTimeZone(),
  });

  return (
    <div className="mx-auto w-full max-w-[860px] px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
      <PageHeader title={isTr ? 'Duyurular' : 'Announcements'} />

      {announcements.length === 0 ? (
        <EmptyState
          title={isTr ? 'Şu an duyuru yok' : 'No announcements right now'}
          body={isTr ? 'Yenilikler ve planlı bakımlar burada yazılır.' : 'News and planned maintenance appear here.'}
        />
      ) : (
        <div className="bz-card px-5 sm:px-6">
          <ul className="pn-list">
            {announcements.map((a) => {
              const level = severity(a.severity);
              return (
                <li key={a.id} className="py-5 sm:py-6">
                  <article>
                    <h2 className="text-[17px] font-medium leading-[1.35] text-pn-ink">{a.title}</h2>
                    <p className="mt-0.5 text-[13px] text-pn-muted">
                      {level && <span className={`font-medium ${level.className}`}>{level.text}, </span>}
                      {day.format(a.createdAt)}
                    </p>
                    <p className="mt-2 max-w-[68ch] whitespace-pre-line text-[15px] leading-[1.55] text-pn-ink">{a.message}</p>
                  </article>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
