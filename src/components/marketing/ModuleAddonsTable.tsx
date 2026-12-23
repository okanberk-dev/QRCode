import Link from 'next/link';
import type { PublicPlan } from '@/lib/subscription-plans';
import { moduleAddonPrices, type ModuleAddonRow } from '@/lib/module-addons';
import { moduleBody, moduleName } from '@/lib/module-addon-copy';
import type { PlanModuleKey } from '@/lib/plan-modules-catalog';
import { addonPriceOn, formatAddonPrice, joinPlanNames } from '@/lib/plan-offer';
import { SitePhoto } from '@/components/marketing/ritim/blocks';
import type { SiteImageName } from '@/components/marketing/ritim/media';

/**
 * "Modülleri ayrı da alabilirsiniz" on /pricing (server component, CLAUDE.md
 * §5.2, §15.2). One picture card per module that is sold as a monthly add-on
 * (`module_addons`, getModuleAddonRows → moduleAddonPrices): what it does,
 * its monthly price in the page's currency and the packages that already
 * include it; the card opens the module's own page. A module is listed only
 * when at least one package can really sell it (card-paid via PayNKolay,
 * deciding its modules, not including it: addonPriceOn, the same rule as the
 * comparison table), so the page never advertises an add-on that cannot be
 * bought. Renders nothing otherwise.
 */

type Locale = 'tr' | 'en';

const COPY = {
  tr: {
    title: 'Modül fiyatları',
    lead: 'Ücretsiz Genel paketin üstüne istediğiniz modülü aylık ücretle tek tek eklersiniz; yalnız kullandığınız için ödersiniz.',
    perMonth: '/ay',
    includedIn: (names: string) => `${names} paketinde dahil`,
    includedInMany: (names: string) => `${names} paketlerinde dahil`,
    membership: 'Mesai takibi ücretli her üyeliğe dahildir: hangi modülü eklerseniz ekleyin, ek ücret ödemeden açılır.',
    membershipLink: 'Mesai takibini inceleyin',
    notes: [
      'Eklediğiniz modül hesabınızdaki tüm işletmelerde açılır.',
      '14 günlük ücretsiz denemede tüm ek modüller açıktır; deneme bitince yalnız eklediğiniz modüller için ödersiniz.',
      'Modülü yukarıdaki Genel paket kartında seçip kartla ödersiniz; panelde Modüller sayfasından ya da Hesabım → Plan ve faturalama bölümünden de eklersiniz.',
      'Yıllık ödemede modül 10 ayın fiyatıdır. Fiyatlar KDV dahildir.',
    ],
  },
  en: {
    title: 'Module prices',
    lead: 'Add any module to the free General plan for a monthly price, one by one; you pay only for what you use.',
    perMonth: '/mo',
    includedIn: (names: string) => `Included in the ${names} plan`,
    includedInMany: (names: string) => `Included in the ${names} plans`,
    membership: 'Staff hours are included in every paid membership: whichever module you add, they turn on at no extra cost.',
    membershipLink: 'Explore staff hours',
    notes: [
      'A module you add turns on for every business in your account.',
      'Every add-on module is on during the 14-day free trial; after it you pay only for the modules you add.',
      'Pick a module on the General plan card above and pay by card; in the panel you can also add it from the Modules page or under Account → Plan & billing.',
      'With yearly payment a module costs the price of 10 months. Card payments are charged in Turkish lira.',
    ],
  },
} as const;

/** The picture and the page of each module. */
const MODULE_PAGE: Record<PlanModuleKey, { photo: SiteImageName; href: string }> = {
  pulseAi: { photo: 'pulse-ai-taslak', href: '/features/pulse-ai' },
  aiAnalytics: { photo: 'analitik-bloklar', href: '/features/analytics-reports' },
  menu: { photo: 'qr-menu', href: '/features/menu' },
  surveys: { photo: 'anket-telefon', href: '/features/surveys' },
  loyalty: { photo: 'sadakat-karti', href: '/features/loyalty' },
  externalPlatforms: { photo: 'cok-platform', href: '/integrations' },
  googleReviews: { photo: 'google-profil', href: '/features/google-reviews' },
  attendance: { photo: 'mesai-kapi', href: '/features/attendance' },
};

export default function ModuleAddonsTable({
  locale,
  plans,
  rows,
}: {
  locale: Locale;
  plans: PublicPlan[];
  rows: readonly ModuleAddonRow[];
}) {
  if (plans.length === 0) return null;
  const prices = moduleAddonPrices(rows);
  const sold = prices.filter((m) => plans.some((p) => addonPriceOn(p, m.key, prices) != null));
  if (sold.length === 0) return null;
  const copy = COPY[locale];

  return (
    <section aria-labelledby="pricing-addons-title" className="py-[72px] lg:py-[112px]">
      <div className="rt-container">
        <div className="rt-section-head">
          <div className="rt-section-head__text">
            <h2 id="pricing-addons-title" className="rt-t-h1">
              {copy.title}
            </h2>
            <p className="rt-t-lead">{copy.lead}</p>
          </div>
        </div>
        <ul className="rt-cards rt-cards--3 rt-cards--stack">
          {sold.map((m) => {
            const page = MODULE_PAGE[m.key as PlanModuleKey];
            const including = plans.filter((p) => !p.contactSales && p.moduleKeys.includes(m.key)).map((p) => p.name);
            const names = joinPlanNames(including, locale);
            return (
              <li key={m.key}>
                <Link href={`/${locale}${page.href}`} className="rt-card rt-card--wide">
                  <span className="rt-card__media">
                    <SitePhoto
                      name={page.photo}
                      locale={locale}
                      decorative
                      sizes="(max-width: 767px) 92vw, (max-width: 1023px) 46vw, 402px"
                    />
                  </span>
                  <div className="rt-card__body">
                    <h3 className="rt-card__title rt-card__title--price">
                      <span>{moduleName(m.key, locale)}</span>
                      <span className="rt-card__price">
                        {formatAddonPrice(m, locale)}
                        <small>{copy.perMonth}</small>
                      </span>
                    </h3>
                    <p className="rt-card__text">{moduleBody(m.key, locale)}</p>
                    {including.length > 0 ? (
                      <p className="rt-hint">{including.length > 1 ? copy.includedInMany(names) : copy.includedIn(names)}</p>
                    ) : null}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
        <ul
          className="rt-checklist rt-checklist--cols mt-14 max-w-[1120px] text-[var(--rt-ink-700)]"
          style={{ '--rt-col-min': '420px' } as React.CSSProperties}
        >
          {/* Never sold on its own, so it has no card above. */}
          <li>
            <span>
              {copy.membership}{' '}
              <Link href={`/${locale}${MODULE_PAGE.attendance.href}`} className="rt-link">
                {copy.membershipLink}
              </Link>
            </span>
          </li>
          {copy.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
