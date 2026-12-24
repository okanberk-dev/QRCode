import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifyJwt, isAdminRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import type { Locale } from '@/lib/translations';
import {
  businessLimitMessage,
  extraBusinessCheckoutHref,
  getOwnerBusinessLimit,
  isBusinessLimitReached,
  ownerBusinessCount,
} from '@/lib/plan-limits';
import { PageHeader } from '@/components/ui';
import CreateBusinessClient from './_components/CreateBusinessClient';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ locale: string }>;
}

export default async function NewRestaurantPage({ params }: PageProps) {
  const { locale: localeParam } = await params;
  const locale: Locale = localeParam === 'en' ? 'en' : 'tr';
  const cookieStore = await cookies();
  const token = cookieStore.get('user_token')?.value;
  if (!token) redirect(`/${locale}/auth/login?next=/${locale}/dashboard/restaurants/new`);

  const payload = await verifyJwt(token);
  if (!payload || typeof payload.userId !== 'string') {
    redirect(`/${locale}/auth/login?next=/${locale}/dashboard/restaurants/new`);
  }
  const tokenRole = typeof payload.role === 'string' ? payload.role : 'restaurant_owner';
  if (isAdminRole(tokenRole)) {
    redirect(`/${locale}/auth/login?next=/${locale}/dashboard/restaurants/new`);
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, email: true, role: true },
  });
  if (!user) redirect(`/${locale}/auth/login?next=/${locale}/dashboard/restaurants/new`);

  // §22 — team_member / area manager cannot create businesses (backend
  // `canWriteRestaurant` + create POST gate). Bounce them to the list instead
  // of rendering a form they cannot submit.
  if ((user.role || 'restaurant_owner') === 'team_member') {
    redirect(`/${locale}/dashboard/restaurants`);
  }

  // Plan business limit (CLAUDE.md §15.2): show the upgrade path instead of a
  // form the API would reject after the owner filled it in.
  const limit = await getOwnerBusinessLimit(user.id);
  if (limit && isBusinessLimitReached(await ownerBusinessCount(user.id), limit.maxBusinesses)) {
    const isTr = locale === 'tr';
    // One more business (CLAUDE.md §15.2), straight to the card payment: an extra one on the
    // current plan, or on free use the first plan for all businesses and the new one.
    const firstPlan = limit.extra?.firstPlan;
    const addOneHref = extraBusinessCheckoutHref(limit, locale);
    return (
      <div className="mx-auto w-full max-w-[920px] px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
        <PageHeader
          trail={[{ label: isTr ? 'İşletmeler' : 'Businesses', href: `/${locale}/dashboard/restaurants` }]}
          crumb={isTr ? 'İşletme ekle' : 'Add business'}
          title={isTr ? 'İşletme ekle' : 'Add business'}
        />
        <section className="bz-card p-5 sm:p-6">
          <h2 className="pn-card-title text-pn-ink">
            {isTr ? 'Paketinizin işletme sınırına ulaştınız' : 'You have reached your plan’s business limit'}
          </h2>
          <p className="mt-1 max-w-[62ch] text-[14px] leading-[1.5] text-pn-muted">{businessLimitMessage(limit, locale)}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
            {addOneHref ? (
              // Raw anchor: an API route that answers with the payment hand-off page.
              <a href={addOneHref} className="bz-btn-primary">
                {firstPlan
                  ? isTr
                    ? `${firstPlan.nameTr} paketini alın`
                    : `Get the ${firstPlan.nameEn} plan`
                  : isTr
                    ? 'Ek işletme alın'
                    : 'Buy an extra business'}
              </a>
            ) : null}
            <Link
              href={limit.isFree ? `/${locale}/pricing` : `/${locale}/dashboard/account?section=billing`}
              className={
                addOneHref
                  ? 'inline-flex min-h-[44px] items-center text-[14px] text-pn-ink underline underline-offset-4'
                  : 'bz-btn-primary'
              }
            >
              {isTr ? 'Paketleri karşılaştırın' : 'Compare plans'}
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <CreateBusinessClient locale={locale} initialNotificationEmail={user.email} />
  );
}
