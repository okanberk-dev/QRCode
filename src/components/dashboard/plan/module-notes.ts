// Client-safe, pure (no React, no Prisma): tests/module-trial-note.test.ts.
import type { ModuleOverview, ModuleOverviewCta, ModuleOverviewRow } from '@/lib/module-overview';
import type { PlanModuleKey } from '@/lib/plan-modules-catalog';

/**
 * Texts around paid modules in the owner panel (CLAUDE.md §5.2, §15.2):
 *
 * - `trialNoteContent` — the one-line note a module page shows during the
 *   14-day trial ("<Modül> deneme süresince açık. <how to keep it>"), with a
 *   link to the module list. Paying during the trial keeps every module on
 *   until the trial ends (the package and its add-ons apply then,
 *   src/lib/plan-modules.ts); buying goes through the Modüller page, which
 *   shows the prices.
 * - `lockedBuyRoute` — the checkout `PlanLockedNotice` puts first for an owner
 *   who is not on an active card-paid package (free plan, ended trial or
 *   period, no subscription): the module's "buy" call to action from
 *   /api/billing/modules, whose label already carries the price.
 *
 * Every decision about status, price and checkout is made on the server
 * (src/lib/module-overview.ts); this file only picks and words.
 */

export interface TrialNoteContent {
  text: string;
  modulesHref: string;
  modulesLabel: string;
}

function rowFor(overview: ModuleOverview | undefined, module: PlanModuleKey): ModuleOverviewRow | null {
  if (!overview || !Array.isArray(overview.rows)) return null;
  return overview.rows.find((r) => r.key === module) ?? null;
}

function isBuy(cta: ModuleOverviewCta | null | undefined): cta is ModuleOverviewCta {
  return !!cta && cta.kind === 'buy' && typeof cta.href === 'string' && cta.href.length > 0 && !!cta.label?.trim();
}

function fallbackNote(row: ModuleOverviewRow, locale: 'tr' | 'en'): string {
  const tr = locale === 'tr';
  if (row.priceLabel) {
    return tr
      ? `Deneme bitince ücretlidir: Genel pakete ${row.priceLabel} ile eklenir.`
      : `After the trial it is paid: add it to the General plan for ${row.priceLabel}.`;
  }
  return tr ? 'Deneme bitince ücretli bir modül olarak kullanılır.' : 'After the trial it is a paid module.';
}

/**
 * The trial note for one module, or null when nothing should show: not in a
 * trial, the module is not running on the trial (paid, off, not sold),
 * viewers, or no data (loading or error).
 */
export function trialNoteContent(
  overview: ModuleOverview | undefined,
  module: PlanModuleKey,
  locale: 'tr' | 'en',
): TrialNoteContent | null {
  if (!overview || !overview.isTrial) return null;
  if (overview.role !== 'owner' && overview.role !== 'team') return null;
  const row = rowFor(overview, module);
  if (!row || row.status !== 'trial') return null;

  const tr = locale === 'tr';
  const name = row.name?.trim() || module;
  const note = row.note?.trim() || fallbackNote(row, locale);
  // Paid during the trial (planName set): the row note already says "on until the trial ends; then …".
  const text =
    overview.planName && row.note?.trim()
      ? tr
        ? `${name} ${note.charAt(0).toLocaleLowerCase('tr-TR')}${note.slice(1)}`
        : `${name}: ${note.charAt(0).toLowerCase()}${note.slice(1)}`
      : `${tr ? `${name} deneme süresince açık.` : `${name}: included in your free trial.`} ${note}`;

  return {
    text,
    modulesHref: `/${locale}/dashboard/modules`,
    modulesLabel: tr ? 'Modülleri görün' : 'See modules',
  };
}

export interface LockedBuyRouteInput {
  module: PlanModuleKey | string;
  /** `resolveModuleLock(...).kind` for the notice. */
  lockKind: string;
  isTrial: boolean;
  /** plan-context `plan.status` (null without a subscription). */
  planStatus: string | null;
  overview: ModuleOverview | undefined;
}

/**
 * True when `PlanLockedNotice` should ask /api/billing/modules for a buy
 * route: an owner (lock `upgrade` or `contact`) who has no active package.
 * Card owners keep the add-on path (`add_module`), team members `ask_owner`,
 * viewers `hidden`; an owner with an active (manual or card) package keeps
 * the existing answer.
 */
export function wantsLockedBuyRoute(input: Omit<LockedBuyRouteInput, 'overview' | 'module'>): boolean {
  if (input.lockKind !== 'upgrade' && input.lockKind !== 'contact' && input.lockKind !== 'membership') return false;
  return input.isTrial || input.planStatus !== 'active';
}

/** The buy call to action to put first, or null to keep the notice as it is. */
export function lockedBuyRoute(input: LockedBuyRouteInput): ModuleOverviewCta | null {
  if (!wantsLockedBuyRoute(input)) return null;
  if (!input.overview || input.overview.role !== 'owner') return null;
  const row = rowFor(input.overview, input.module as PlanModuleKey);
  if (!row || row.status === 'not_sold' || row.status === 'included' || row.status === 'addon') return null;
  return isBuy(row.cta) ? { ...row.cta, label: row.cta.label.trim() } : null;
}
