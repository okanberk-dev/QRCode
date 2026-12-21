'use client';

import Link from 'next/link';
import { ArrowUpRight, CalendarClock, CreditCard, Lock } from 'lucide-react';
import { Badge, ErrorState, PageHeader } from '@/components/ui';
import type { ModuleOverview, ModuleOverviewRow } from '@/lib/module-overview';
import { useModuleOverview } from '@/components/dashboard/plan/useModuleOverview';
import { ModulesBodySkeleton, MODULES_GRID, MODULES_PAGE_WRAPPER } from './ModulesSkeleton';
import { activeInLine, includedInLine, isExternalCta, isUsable, moduleIcon, statusBadge } from './module-ui';

/**
 * Modüller — every plan module with its price and status (CLAUDE.md §5.2,
 * §15.2): what the package includes, what the owner pays for as an add-on,
 * what is on only during the trial and what can be added for a monthly fee.
 * Decisions come from src/lib/module-overview.ts; this only draws them.
 */
export default function ModulesView({ locale, initialData }: { locale: 'tr' | 'en'; initialData?: ModuleOverview }) {
  const isTr = locale === 'tr';
  const { data, isLoading, isError, isForbidden, refetch } = useModuleOverview(locale, initialData);

  return (
    <div className={MODULES_PAGE_WRAPPER}>
      <PageHeader
        title={isTr ? 'Modüller' : 'Modules'}
        description={
          isTr
            ? 'Paketinize dahil olanlar ve ayrıca ekleyebilecekleriniz.'
            : 'What your plan includes and what you can add to it.'
        }
      />

      {data ? (
        <>
          <SummaryCard overview={data} locale={locale} />
          <ul className={MODULES_GRID}>
            {data.rows.map((row) => (
              <ModuleCard key={row.key} row={row} isTr={isTr} />
            ))}
          </ul>
          <p className="text-[13px] leading-[1.55] text-[#737373]">
            {isTr
              ? 'Fiyatlara KDV dahildir. Yıllık ödemede 10 ay ücret ödersiniz. '
              : 'Card payments are charged in Turkish lira, VAT included. With yearly billing you pay for 10 months. '}
            <Link href={`/${locale}/pricing`} className="font-medium text-pn-ink underline underline-offset-4">
              {isTr ? 'Paketleri karşılaştırın' : 'Compare plans'}
            </Link>
          </p>
        </>
      ) : isForbidden ? (
        // A permission answer (e.g. an admin session without a workspace), not a connection problem.
        <p className="text-[14px] leading-[1.55] text-[#737373]">
          {isTr ? 'Modüller yalnız işletme hesabında görünür.' : 'Modules are shown only in a business account.'}
        </p>
      ) : isError ? (
        <ErrorState
          title={isTr ? 'Modüller yüklenemedi' : 'Could not load the modules'}
          body={isTr ? 'Bağlantınızı kontrol edip tekrar deneyin.' : 'Check your connection and try again.'}
          retryLabel={isTr ? 'Tekrar dene' : 'Try again'}
          onRetry={refetch}
        />
      ) : isLoading ? (
        <ModulesBodySkeleton />
      ) : null}
    </div>
  );
}

function SummaryCard({ overview, locale }: { overview: ModuleOverview; locale: 'tr' | 'en' }) {
  const isTr = locale === 'tr';
  const owner = overview.role === 'owner';
  const locked = overview.rows.some((r) => r.status === 'locked');
  const pricingHref = `/${locale}/pricing`;
  const billingHref = `/${locale}/dashboard/account?section=billing`;

  let icon = <CreditCard size={18} aria-hidden="true" />;
  let title: string;
  let body: string;
  let action: { label: string; href: string } | null = null;

  if (overview.isTrial) {
    icon = <CalendarClock size={18} aria-hidden="true" />;
    const days = overview.trialDaysLeft;
    title =
      days == null
        ? isTr
          ? 'Deneme sürenizdesiniz'
          : 'You are on the free trial'
        : days <= 0
          ? isTr
            ? 'Deneme süreniz bugün bitiyor'
            : 'Your trial ends today'
          : isTr
            ? `Deneme süreniz ${days} gün daha`
            : `${days} ${days === 1 ? 'day' : 'days'} left in your trial`;
    if (overview.planName) {
      // Paid during the trial: the package starts when the trial ends (src/lib/plan-modules.ts).
      body = isTr
        ? `${overview.planName} paketiniz deneme bitince başlar. O zamana kadar modüllerin hepsi açık (Google yanıtları hariç); sonra paketinizdeki ve ek aldığınız modüller açık kalır.`
        : `Your ${overview.planName} plan starts when the trial ends. Until then every module is on (except Google replies); after it, the modules in your plan and your add-ons stay on.`;
    } else {
      body = isTr
        ? 'Deneme süresince modüllerin hepsi açık (Google yanıtları hariç). Deneme bitince seçtiğiniz paketteki modüller açık kalır, diğerlerini aylık ücretle ekleyebilirsiniz.'
        : 'During the trial every module is on (except Google replies). After the trial the modules in the plan you choose stay on, and you can add the others for a monthly fee.';
      if (owner) {
        body = `${body} ${
          isTr
            ? 'Deneme sırasında ödeme yaparsanız modüller deneme sonuna kadar açık kalır; paketiniz deneme bitince başlar.'
            : 'If you pay during the trial, every module stays on until the trial ends; your plan starts when it ends.'
        }`;
      }
    }
    const switchedOff = overview.rows.filter((r) => r.status === 'switched_off').length;
    if (switchedOff > 0) {
      body = `${body} ${
        isTr
          ? `Şu an ${switchedOff} modül işletmenizde kapalı.`
          : `${switchedOff} ${switchedOff === 1 ? 'module is' : 'modules are'} off for your business right now.`
      }`;
    }
    action = owner
      ? overview.planName
        ? { label: isTr ? 'Faturalama' : 'Billing', href: billingHref }
        : { label: isTr ? 'Paketleri karşılaştırın' : 'Compare plans', href: pricingHref }
      : null;
  } else if (locked) {
    icon = <Lock size={18} aria-hidden="true" />;
    title = isTr ? 'Modülleri açmak için paket seçin' : 'Choose a plan to turn modules on';
    body = isTr
      ? 'Paket seçtiğinizde paketteki modüller tüm işletmelerinizde açılır; diğerlerini aylık ücretle ekleyebilirsiniz.'
      : 'When you choose a plan, its modules turn on for all your businesses; you can add the others for a monthly fee.';
    action = owner ? { label: isTr ? 'Paketleri görün' : 'See plans', href: pricingHref } : null;
  } else {
    const inPlan = overview.rows.filter((r) => r.status === 'included').length;
    const addons = overview.rows.filter((r) => r.status === 'addon').length;
    const inUse = overview.rows.filter((r) => r.status === 'active').length;
    title = overview.planName
      ? isTr
        ? `Paketiniz: ${overview.planName}`
        : `Your plan: ${overview.planName}`
      : isTr
        ? 'Paketiniz'
        : 'Your plan';
    const parts = isTr
      ? [
          inPlan > 0 || (addons === 0 && inUse === 0) ? `${inPlan} modül paketinizde` : null,
          addons > 0 ? `${addons} ek modül` : null,
          inUse > 0 ? `${inUse} modül işletmenizde açık` : null,
        ]
      : [
          inPlan > 0 || (addons === 0 && inUse === 0) ? `${inPlan} ${inPlan === 1 ? 'module' : 'modules'} in your plan` : null,
          addons > 0 ? `${addons} ${addons === 1 ? 'add-on' : 'add-ons'}` : null,
          inUse > 0 ? `${inUse} ${inUse === 1 ? 'module' : 'modules'} on for your business` : null,
        ];
    const summary = parts.filter(Boolean).join(', ');
    body = isTr
      ? `${summary.charAt(0).toLocaleUpperCase('tr-TR')}${summary.slice(1)}. Ek modüller tüm işletmelerinizde açılır.`
      : `${summary.charAt(0).toUpperCase()}${summary.slice(1)}. Add-ons turn on for all your businesses.`;
    action = owner ? { label: isTr ? 'Faturalama' : 'Billing', href: billingHref } : null;
  }

  if (!owner) {
    body = `${body} ${isTr ? 'Paketi ve modülleri işletme sahibi yönetir.' : 'The business owner manages the plan and modules.'}`;
  }

  return (
    <section className="bz-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6" aria-labelledby="modules-summary-title">
      <span className="pn-row-icon">{icon}</span>
      <div className="min-w-0 flex-1">
        <h2 id="modules-summary-title" className="pn-card-title text-pn-ink">
          {title}
        </h2>
        <p className="mt-1 max-w-3xl text-[14px] leading-[1.55] text-[#737373]">{body}</p>
      </div>
      {action && (
        <Link href={action.href} className="bz-btn w-full shrink-0 sm:w-auto">
          {action.label}
        </Link>
      )}
    </section>
  );
}

function ModuleCard({ row, isTr }: { row: ModuleOverviewRow; isTr: boolean }) {
  const badge = statusBadge(row.status, isTr);
  const usable = isUsable(row.status);
  const showIncludedIn = row.status === 'available' || row.status === 'addon';
  const inPlans = showIncludedIn ? includedInLine(row, isTr) : null;

  let price: string;
  let caption: string | null = null;
  switch (row.status) {
    case 'included':
      price = isTr ? 'Paketinize dahil' : 'Included in your plan';
      break;
    case 'addon':
      price = row.priceLabel ?? (isTr ? 'Ek modül' : 'Add-on');
      caption = isTr ? 'Ek modül olarak ödüyorsunuz' : 'You pay for it as an add-on';
      break;
    case 'access_gated':
      price = isTr ? 'Ayrıca satılmaz' : 'Not sold separately';
      break;
    case 'switched_off':
      // Still what the owner has: the package, the paid add-on or the trial.
      if (row.offFrom === 'addon') {
        price = row.priceLabel ?? (isTr ? 'Ek modül' : 'Add-on');
        caption = isTr ? 'Ek modül olarak ödüyorsunuz' : 'You pay for it as an add-on';
      } else if (row.offFrom === 'included') {
        price = isTr ? 'Paketinize dahil' : 'Included in your plan';
      } else {
        price = isTr ? 'Denemede' : 'In the trial';
      }
      break;
    case 'active': {
      const on = activeInLine(row, isTr) ?? (isTr ? 'İşletmenizde açık' : 'On for your business');
      if (row.cta?.kind === 'buy' && row.priceLabel) {
        // On in some businesses: the price is for turning it on everywhere.
        price = row.priceLabel;
        caption = on;
      } else {
        price = on;
      }
      break;
    }
    default:
      if (row.everyPlan || !row.priceLabel) {
        // In every paid plan (menu, other platforms): the add-on price never applies. The free plan has neither.
        price = row.everyPlan ? (isTr ? 'Tüm ücretli paketlerde' : 'In every paid plan') : isTr ? 'Paketlerde' : 'In the plans';
      } else {
        price = row.priceLabel;
        caption =
          row.status === 'trial'
            ? isTr
              ? 'Deneme bitince ek modül fiyatı'
              : 'Add-on price after the trial'
            : isTr
              ? 'Ek modül fiyatı'
              : 'Add-on price';
      }
  }

  const cta = row.cta;
  // Long labels ("Başlangıç + Pulse AI yanıt taslakları · ₺748/ay") wrap on phones.
  const ctaClass = `${cta?.kind === 'buy' ? 'bz-btn-primary' : 'bz-btn'} w-full whitespace-normal py-2.5 text-center leading-snug`;

  return (
    <li className="bz-card flex min-h-[300px] flex-col p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <span className="pn-row-icon">{moduleIcon(row.key)}</span>
        <Badge kind={badge.kind}>{badge.label}</Badge>
      </div>
      <h2 className="pn-card-title mt-4 text-pn-ink">{row.name}</h2>
      <p className="mt-1 text-[14px] leading-[1.55] text-[#737373]">{row.description}</p>

      <div className="mt-5">
        <p className="text-[24px] font-medium leading-[1.2] tracking-[-0.01em] text-pn-ink tabular-nums">{price}</p>
        {caption && <p className="mt-1 text-[13px] text-[#9A9A9A]">{caption}</p>}
        {inPlans && <p className="mt-1 text-[13px] text-[#737373]">{inPlans}</p>}
      </div>
      {row.note && <p className="mt-3 text-[13px] leading-[1.55] text-[#737373]">{row.note}</p>}

      {(cta || (usable && row.pageHref)) && (
        <div className="mt-auto flex flex-col gap-2 pt-5 sm:flex-row sm:flex-wrap">
          {cta &&
            (isExternalCta(cta.href) ? (
              <a href={cta.href} rel="nofollow" className={`${ctaClass} sm:flex-1`}>
                {cta.label}
              </a>
            ) : (
              <Link href={cta.href} className={`${ctaClass} sm:flex-1`}>
                {cta.label}
              </Link>
            ))}
          {usable && row.pageHref && (
            <Link href={row.pageHref} className={`bz-btn ${cta ? 'w-full sm:w-auto' : 'w-full'}`}>
              {isTr ? 'Açın' : 'Open'}
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
    </li>
  );
}
