import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { verifyJwt, isAdminRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { PageHeader } from '@/components/ui';
import { AnalyticsKpiGrid } from '@/components/dashboard/analytics/AnalyticsKpiGrid';
import { toAdminRow, type AdminPlanRow } from '@/lib/subscription-plans';
import {
  REVENUE_SUBSCRIPTION_SELECT,
  buildPlanDistribution,
  classifyOwnerPlan,
  formatTry,
  summarizeRevenue,
} from '@/lib/admin-bi';
import PlansManager from '@/components/admin/PlansManager';
import ModuleAddonsManager, { type ModuleAddonAdminRow } from '@/components/admin/ModuleAddonsManager';
import { getModuleAddonRows, invalidateModuleAddonRows } from '@/lib/module-addons-server';
import { PLAN_MODULES } from '@/lib/plan-modules-catalog';
import { resolveDisplayTimeZone } from '@/lib/timezone';

export const metadata: Metadata = {
  title: 'Abonelikler',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

const DAY = 24 * 60 * 60 * 1000;

/** Owners whose invoice has no plan (§15.2: `plan` is a period, never a plan's name). */
const PERIOD_NAME: Record<string, string> = { monthly: 'Aylık', yearly: 'Yıllık', enterprise: 'Kurumsal' };

/**
 * Subscriptions (CLAUDE.md §15.2): who pays and how much, the plans, who is on
 * which. Owners pay by card on the pricing page; a contract is written in the
 * owner's own billing window (/admin/members).
 */
export default async function AdminPlansPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get('admin_token')?.value || cookieStore.get('user_token')?.value;
  if (!token) redirect('/admin');
  const payload = await verifyJwt(token);
  if (!payload || !isAdminRole(payload.role as string | undefined)) redirect('/admin');

  const ownersQuery = () =>
    prisma.user.findMany({
      where: { role: 'restaurant_owner' },
      select: { id: true, name: true, email: true, plan: true, trialEndsAt: true, isActive: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
  const subscriptionsQuery = () => prisma.billingSubscription.findMany({ select: REVENUE_SUBSCRIPTION_SELECT });
  // One snapshot; when the plans cannot be read the numbers still open.
  let owners: Awaited<ReturnType<typeof ownersQuery>>;
  let subscriptions: Awaited<ReturnType<typeof subscriptionsQuery>>;
  let plans: AdminPlanRow[];
  try {
    const [ownerRows, subscriptionRows, planRows] = await prisma.$transaction([
      ownersQuery(),
      subscriptionsQuery(),
      prisma.subscriptionPlan.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
    ]);
    owners = ownerRows;
    subscriptions = subscriptionRows;
    plans = planRows.map(toAdminRow);
  } catch {
    [owners, subscriptions] = await prisma.$transaction([ownersQuery(), subscriptionsQuery()]);
    plans = [];
  }
  const now = new Date();

  // What owners who once bought single modules renew them for; read fresh, the
  // prices are edited right here.
  invalidateModuleAddonRows();
  const addonRows = await getModuleAddonRows();
  const addons: ModuleAddonAdminRow[] = PLAN_MODULES.flatMap((m) => {
    const row = addonRows.find((r) => r.key === m.key);
    return row ? [{ ...row, nameTr: m.tr, nameEn: m.en }] : [];
  });
  const modulesInUse = subscriptions.length === 0 ? 0 : await prisma.billingSubscription.count({
    where: { status: { in: ['active', 'past_due'] }, addonModules: { isEmpty: false } },
  });

  const { buckets, counts } = buildPlanDistribution({ owners, subscriptions, tiers: plans, now, includeEmptyTiers: false });
  const plansById = new Map(plans.map((p) => [p.id, p]));
  const revenue = summarizeRevenue(subscriptions, plansById);
  const trialDays = owners
    .filter((o) => o.plan === 'trial' && o.trialEndsAt && o.trialEndsAt > now)
    .map((o) => Math.ceil(((o.trialEndsAt as Date).getTime() - now.getTime()) / DAY));
  const averageTrialDays = trialDays.length ? Math.round(trialDays.reduce((a, b) => a + b, 0) / trialDays.length) : null;

  const subscriptionOf = new Map(subscriptions.map((s) => [s.userId, s]));
  const payers = owners.filter((o) => classifyOwnerPlan(o, subscriptionOf.get(o.id), now) === 'paid').slice(0, 5);
  const planNameOf = (ownerId: string, period: string | null) => {
    const planId = subscriptionOf.get(ownerId)?.subscriptionPlanId;
    const plan = planId ? plansById.get(planId) : undefined;
    return plan?.nameTr || PERIOD_NAME[(period || '').toLowerCase()] || 'Ücretli';
  };
  const day = new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: resolveDisplayTimeZone(),
  });

  return (
    <div className="mx-auto max-w-[1440px] space-y-3 px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
      <PageHeader
        title="Abonelikler"
        subtitle={
          counts.paid > 0
            ? `${owners.length} işletme sahibinden ${counts.paid} tanesi ödüyor.`
            : 'Henüz ödeyen yok.'
        }
      />

      <AnalyticsKpiGrid
        label="Özet"
        kpis={[
          {
            label: 'Aylık gelir',
            value: formatTry(revenue.mrrTry),
            info: 'Aktif abonelerin bir aylık ödemesi; yıllık ödeyenler on ikide biriyle sayılır. Fatura tutarı yazılmamışsa paketin fiyatı alınır.',
            subtitle:
              revenue.unpricedSubscriptions > 0
                ? `${revenue.unpricedSubscriptions} abonenin tutarı yazılmamış`
                : `${revenue.activeSubscriptions} aktif abonelik`,
          },
          {
            label: 'Ödeyen',
            value: String(counts.paid),
            subtitle: owners.length ? `Tüm sahipler içinde %${Math.round((counts.paid / owners.length) * 100)}` : undefined,
          },
          {
            label: 'Denemede',
            value: String(counts.trial),
            subtitle: averageTrialDays != null ? `Ortalama ${averageTrialDays} gün kaldı` : 'Süren deneme yok',
          },
          {
            label: 'İşletme sahibi',
            value: String(owners.length),
            subtitle: `${owners.filter((o) => o.isActive).length} hesap açık`,
          },
        ]}
      />

      <PlansManager initialPlans={plans} initialUsage={revenue.usageByPlanId} />

      <div className="grid gap-3 lg:grid-cols-2">
        <section aria-labelledby="who-title" className="bz-card p-5 sm:p-6">
          <h2 id="who-title" className="pn-card-title">
            Kim hangi pakette
          </h2>
          {owners.length === 0 ? (
            <p className="mt-4 text-[14px] text-pn-muted">Henüz işletme sahibi yok.</p>
          ) : (
            <ul className="mt-4 space-y-4">
              {buckets.map((b) => (
                <li key={b.key}>
                  <div className="mb-2 flex justify-between gap-3 text-[14px]">
                    <span className="min-w-0 truncate text-pn-ink">{b.label}</span>
                    <span className="shrink-0 tabular-nums text-pn-muted">{b.count}</span>
                  </div>
                  <span className="pn-share" aria-hidden="true">
                    <span style={{ width: `${(b.count / owners.length) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="payers-title" className="bz-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 id="payers-title" className="pn-card-title">
              Son ödeyenler
            </h2>
            <Link href="/admin/members" className="bz-btn">
              Tüm sahipler
            </Link>
          </div>
          {payers.length === 0 ? (
            <p className="mt-4 text-[14px] leading-[1.55] text-pn-muted">
              Henüz ödeyen yok. Kartla ödeyenler buraya kendiliğinden düşer; sözleşmeyle çalıştığınız sahibin faturasını
              İşletme sahipleri sayfasından yazarsınız.
            </p>
          ) : (
            <ul className="pn-list mt-2">
              {payers.map((o) => (
                <li key={o.id}>
                  <Link href={`/admin/members/${o.id}`} className="pn-list-row">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium text-pn-ink">{o.name || o.email.split('@')[0]}</span>
                      <span className="block truncate text-[13px] text-pn-muted">
                        {o.email}, {day.format(o.createdAt)} kaydı
                      </span>
                    </span>
                    <span className="shrink-0 text-[14px] text-pn-ink">{planNameOf(o.id, o.plan)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {payload.role === 'superadmin' && <ModuleAddonsManager initialAddons={addons} inUse={modulesInUse} />}
    </div>
  );
}
