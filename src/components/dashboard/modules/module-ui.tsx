import type { ReactNode } from 'react';
import { BadgeCheck, ClipboardList, Clock, Gift, Plug, Sparkles, TrendingUp, UtensilsCrossed } from 'lucide-react';
import type { BadgeKind } from '@/components/ui';
import type { ModuleOverviewRow, ModuleRowStatus } from '@/lib/module-overview';
import type { PlanModuleKey } from '@/lib/plan-modules-catalog';
import { joinPlanNames } from '@/lib/plan-offer';

/** Shared bits of the Modüller page and the home card (no hooks; server-safe). */

export function moduleIcon(key: PlanModuleKey, size = 18): ReactNode {
  const props = { size, 'aria-hidden': true as const };
  switch (key) {
    case 'googleReviews':
      return <BadgeCheck {...props} />;
    case 'pulseAi':
      return <Sparkles {...props} />;
    case 'aiAnalytics':
      return <TrendingUp {...props} />;
    case 'menu':
      return <UtensilsCrossed {...props} />;
    case 'surveys':
      return <ClipboardList {...props} />;
    case 'loyalty':
      return <Gift {...props} />;
    case 'externalPlatforms':
      return <Plug {...props} />;
    case 'attendance':
      return <Clock {...props} />;
  }
}

const STATUS: Record<ModuleRowStatus, { kind: BadgeKind; tr: string; en: string }> = {
  included: { kind: 'ok', tr: 'Paketinizde', en: 'In your plan' },
  addon: { kind: 'dark', tr: 'Ek modül', en: 'Add-on' },
  trial: { kind: 'info', tr: 'Denemede açık', en: 'On during the trial' },
  active: { kind: 'ok', tr: 'Kullanılıyor', en: 'In use' },
  switched_off: { kind: 'off', tr: 'Kapalı', en: 'Off' },
  available: { kind: 'off', tr: 'Eklenebilir', en: 'Can be added' },
  locked: { kind: 'off', tr: 'Kapalı', en: 'Off' },
  not_sold: { kind: 'off', tr: 'Paketinizde yok', en: 'Not in your plan' },
  access_gated: { kind: 'warn', tr: 'Erişim bekleniyor', en: 'Waiting for access' },
};

export function statusBadge(status: ModuleRowStatus, isTr: boolean): { kind: BadgeKind; label: string } {
  const s = STATUS[status];
  return { kind: s.kind, label: isTr ? s.tr : s.en };
}

/** "Büyüme ve Franchise paketlerinde var" / "In the Growth and Franchise plans". */
export function includedInLine(row: ModuleOverviewRow, isTr: boolean): string | null {
  const names = row.includedIn;
  if (names.length === 0) return null;
  if (isTr) return `${joinPlanNames(names, 'tr')} ${names.length > 1 ? 'paketlerinde' : 'paketinde'} var`;
  return `In the ${joinPlanNames(names, 'en')} plan${names.length > 1 ? 's' : ''}`;
}

/** The module can be opened now (its page is usable). */
export function isUsable(status: ModuleRowStatus): boolean {
  return status === 'included' || status === 'addon' || status === 'trial' || status === 'active';
}

/** "İşletmenizde açık" / "3 işletmeden 1 tanesinde açık" for an `active` row. */
export function activeInLine(row: ModuleOverviewRow, isTr: boolean): string | null {
  const a = row.activeIn;
  if (!a) return null;
  if (a.on >= a.total) {
    if (a.total > 1) return isTr ? 'Tüm işletmelerinizde açık' : 'On for all your businesses';
    return isTr ? 'İşletmenizde açık' : 'On for your business';
  }
  return isTr ? `${a.total} işletmeden ${a.on} tanesinde açık` : `On for ${a.on} of ${a.total} businesses`;
}

/** Checkout and mail links are plain anchors (CLAUDE.md §44: never Next <Link> for the checkout route). */
export function isExternalCta(href: string): boolean {
  return href.startsWith('/api/') || href.startsWith('/billing/') || href.startsWith('mailto:');
}
