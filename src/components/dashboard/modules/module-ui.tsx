import type { ReactNode } from 'react';
import { BadgeCheck, ClipboardList, Clock, Gift, Plug, Sparkles, TrendingUp, UtensilsCrossed } from 'lucide-react';
import type { ModuleOverviewRow, ModuleRowStatus } from '@/lib/module-overview';
import type { PlanModuleKey } from '@/lib/plan-modules-catalog';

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

const OPEN = 'text-pn-ink', CLOSED = 'text-pn-muted';

const STATUS: Record<ModuleRowStatus, { tone: string; tr: string; en: string }> = {
  included: { tone: OPEN, tr: 'Paketinizde', en: 'In your plan' },
  addon: { tone: OPEN, tr: 'Ek modül', en: 'Add-on' },
  trial: { tone: OPEN, tr: 'Denemede açık', en: 'On during the trial' },
  active: { tone: OPEN, tr: 'Kullanılıyor', en: 'In use' },
  switched_off: { tone: CLOSED, tr: 'Kapalı', en: 'Off' },
  locked: { tone: CLOSED, tr: 'Kapalı', en: 'Off' },
  not_sold: { tone: CLOSED, tr: 'Paketinizde yok', en: 'Not in your plan' },
  access_gated: { tone: 'text-pn-warn', tr: 'Erişim bekleniyor', en: 'Waiting for access' },
};

/** The state of a module as one word, with its text colour. */
export function statusWord(status: ModuleRowStatus, isTr: boolean): { tone: string; label: string } {
  const s = STATUS[status];
  return { tone: s.tone, label: isTr ? s.tr : s.en };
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
