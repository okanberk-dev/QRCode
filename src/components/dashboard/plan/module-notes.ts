// Client-safe, pure (no React, no Prisma): tests/module-trial-note.test.ts.
import type { ModuleOverview, ModuleOverviewRow } from '@/lib/module-overview';
import type { PlanModuleKey } from '@/lib/plan-modules-catalog';

/**
 * The one-line note a module page shows during the 14-day trial ("<Modül>
 * deneme süresince açık. <how to keep it>"), with a link to the plans on the
 * Modüller page. Paying during the trial keeps every module on until the trial
 * ends (the package applies then, src/lib/plan-modules.ts). Status and wording
 * come from src/lib/module-overview.ts; this file only picks.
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
  if (!row || row.status !== 'trial' || !row.note) return null;

  const tr = locale === 'tr';
  const { name, note } = row;
  // Paid during the trial (planName set): the row note already says "on until the trial ends; then …".
  const text = overview.planName
    ? tr
      ? `${name} ${note.charAt(0).toLocaleLowerCase('tr-TR')}${note.slice(1)}`
      : `${name}: ${note.charAt(0).toLowerCase()}${note.slice(1)}`
    : `${tr ? `${name} deneme süresince açık.` : `${name}: included in your free trial.`} ${note}`;

  return {
    text,
    modulesHref: `/${locale}/dashboard/modules`,
    modulesLabel: tr ? 'Paketleri gör' : 'See plans',
  };
}
