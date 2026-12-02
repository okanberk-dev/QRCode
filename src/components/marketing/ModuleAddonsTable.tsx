import { Check, Plus } from 'lucide-react';
import type { PublicPlan } from '@/lib/subscription-plans';
import { moduleAddonPrices, type ModuleAddonRow } from '@/lib/module-addons';
import { moduleBody, moduleName } from '@/lib/module-addon-copy';
import { addonPriceOn, formatAddonPrice, joinPlanNames } from '@/lib/plan-offer';
import SectionHeader from '@/components/marketing/commercial/SectionHeader';
import { CONTAINER, SECTION_Y } from '@/components/marketing/commercial/styles';

/**
 * "Modülleri ayrı da alabilirsiniz" on /pricing (server component, CLAUDE.md
 * §5.2, §15.2). One card per module that is sold as a monthly add-on
 * (`module_addons`, getModuleAddonRows → moduleAddonPrices): what it does,
 * its monthly price in the page's currency and the packages that already
 * include it. A module is listed only when at least one package can really
 * sell it (card-paid via PayNKolay, deciding its modules, not including it:
 * addonPriceOn, the same rule as the comparison table), so the page never
 * advertises an add-on that cannot be bought. Renders nothing otherwise.
 */

type Locale = 'tr' | 'en';

const COPY = {
  tr: {
    eyebrow: 'Ek modüller',
    title: 'Modülleri ayrı da alabilirsiniz',
    lead: 'Paketinizde olmayan bir modülü aylık ücretle hesabınıza ekleyebilirsiniz; bir üst pakete geçmeniz gerekmez.',
    perMonth: '/ay',
    includedIn: (names: string) => `${names} paketinde dahil`,
    includedInMany: (names: string) => `${names} paketlerinde dahil`,
    inNone: 'Yalnız ek modül olarak',
    notes: [
      'Eklediğiniz modül hesabınızdaki tüm işletmelerde açılır.',
      '14 günlük ücretsiz denemede modüller açıktır; deneme bitince paketinizde olmayan modül aylık ücretlidir.',
      'Modülü yukarıdaki paket kartında seçip paketle birlikte ödersiniz; paketiniz varsa panelde Hesabım → Plan ve faturalama bölümünden de eklersiniz.',
      'Yıllık ödemede modül de 10 ayın fiyatıdır. Fiyatlar KDV dahildir.',
    ],
  },
  en: {
    eyebrow: 'Add-on modules',
    title: 'You can also buy modules on their own',
    lead: 'Add a module your plan does not include for a monthly price; you do not have to move to a bigger plan.',
    perMonth: '/mo',
    includedIn: (names: string) => `Included in the ${names} plan`,
    includedInMany: (names: string) => `Included in the ${names} plans`,
    inNone: 'Only as an add-on',
    notes: [
      'A module you add turns on for every business in your account.',
      'Modules are on during the 14-day free trial; after it, a module your plan does not include has a monthly price.',
      'Pick a module on a plan card above and pay for it with the plan; with a plan already, you can also add it in the panel under Account → Plan & billing.',
      'With yearly payment a module also costs the price of 10 months. Card payments are charged in Turkish lira.',
    ],
  },
} as const;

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
    <section aria-labelledby="pricing-addons-title" className={`border-t border-[#EDEDED] ${SECTION_Y}`}>
      <div className={CONTAINER}>
        <SectionHeader id="pricing-addons-title" eyebrow={copy.eyebrow} title={copy.title} lead={copy.lead} />
        <ul className="mt-10 grid grid-cols-1 gap-4 sm:mt-12 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
          {sold.map((m) => {
            const including = plans.filter((p) => p.moduleKeys.includes(m.key)).map((p) => p.name);
            const names = joinPlanNames(including, locale);
            return (
              <li
                key={m.key}
                className="flex flex-col rounded-[20px] border border-[#EDEDED] bg-white p-6"
                aria-labelledby={`addon-${m.key}`}
              >
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#EAF9B8] text-[#0A0A0A]"
                >
                  <Plus size={18} strokeWidth={2} />
                </span>
                <h3 id={`addon-${m.key}`} className="mt-5 text-[18px] leading-[1.3] text-[#0A0A0A]">
                  {moduleName(m.key, locale)}
                </h3>
                <p className="mt-2 flex-1 text-[15px] leading-[1.6] text-[#525252]">{moduleBody(m.key, locale)}</p>
                <p className="mt-5 flex items-baseline gap-1">
                  <span className="text-[28px] leading-none tabular-nums text-[#0A0A0A]">
                    {formatAddonPrice(m, locale)}
                  </span>
                  <span className="text-[14px] text-[#525252]">{copy.perMonth}</span>
                </p>
                <p className="mt-3 text-[13px] leading-[1.5] text-[#525252]">
                  {including.length === 0
                    ? copy.inNone
                    : including.length > 1
                      ? copy.includedInMany(names)
                      : copy.includedIn(names)}
                </p>
              </li>
            );
          })}
        </ul>
        <ul className="mt-8 grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
          {copy.notes.map((note) => (
            <li key={note} className="flex items-start gap-3 text-[15px] leading-[1.55] text-[#0A0A0A]">
              <span
                aria-hidden="true"
                className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#C6F24E] text-[#0A0A0A]"
              >
                <Check size={12} strokeWidth={2.75} />
              </span>
              {note}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
