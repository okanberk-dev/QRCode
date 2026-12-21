// "Paket süreniz doluyor" — a paid card period (PayNKolay, CLAUDE.md §44) is
// one month or one year and is never charged automatically, so the owner is
// reminded about a week (`7d`) and about a day (`1d`) before it ends. Sent by
// runPlanEndingReminders (src/lib/plan-ending-reminders.ts) from the daily
// lifecycle cron; when saved-card reminder mode is on, the renewal engine
// sends billing-renewal-upcoming instead.
//
// Copy is DB-driven (loadMailCopy) except two sentences that must always
// match the product: no automatic charge, and what happens when the period
// ends without payment (afterLapseSentence, src/lib/free-tier.ts).

import { PULSE } from '../tokens';
import { pulseLayout } from '../layout';
import { escapeHtml } from '../escape';
import { renderButton, renderP, spacer } from '../components';
import { lcDropNameToken, lcFootnote, lcHasName, lcHero, lcPage, lcSection } from './lifecycle-ui';
import { billingDetails, billingDetailsText, type BillingDetailRow } from './billing-mail-parts';
import { loadMailCopy } from '../copy-loader';
import { deepSubstitute } from '../placeholders';
import { PLAN_ENDING_REMINDER_DEFAULTS } from './lifecycle-defaults';
import { afterLapseSentence } from '@/lib/free-tier';
import { formatFullDateTimeInTimeZone } from '@/lib/timezone';

export interface PlanEndingReminderParams {
  firstName?: string | null;
  /** Plan name in the recipient's language. */
  planName: string;
  /** BillingSubscription.renewsAt — the end of the paid period. */
  periodEnd: Date;
  /** Whole days left (at least 1, see daysLeftUntil). */
  daysLeft: number;
  cycle: 'monthly' | 'yearly';
  /** PayNKolay checkout link for the same plan and cycle (or the pricing page). */
  renewUrl: string;
  /** Businesses the owner has; decides what happens after the period ends. */
  businessCount: number;
  /** Modules on now that a lapse turns off, and the pinned ones that stay (afterLapseSentence). */
  lapseModules?: { closing: readonly string[]; kept?: readonly string[] } | null;
  /** `7d` about a week before the end, `1d` in the last two days. */
  variant: '7d' | '1d';
}

/** Rendered in code so it can never drift from how card payments work. */
const NO_AUTO_CHARGE = {
  tr: 'Otomatik çekim yapılmaz; süreyi uzatmak için ödeme sayfasında kartınızla ödersiniz.',
  en: 'There is no automatic charge; to extend your plan, you pay by card on the payment page.',
} as const;

/** "3 gün" / "1 day" / "3 days". */
export function planEndingDaysLabel(days: number, locale: 'tr' | 'en'): string {
  const n = Math.max(1, Math.round(days));
  if (locale === 'en') return n === 1 ? '1 day' : `${n} days`;
  return `${n} gün`;
}

export async function renderPlanEndingReminder(
  params: PlanEndingReminderParams,
  locale: 'tr' | 'en' = 'tr',
): Promise<{ subject: string; html: string; text: string }> {
  const loc: 'tr' | 'en' = locale === 'en' ? 'en' : 'tr';
  const isTr = loc === 'tr';
  const planName = (params.planName || '').trim() || 'Buaze';
  // Period end in the display time zone (Europe/Istanbul, CLAUDE.md §46).
  const date = formatFullDateTimeInTimeZone(params.periodEnd, loc);
  const daysLabel = planEndingDaysLabel(params.daysLeft, loc);
  const lastCall = params.variant === '1d';

  const subject = isTr
    ? `Paket süreniz doluyor: ${daysLabel} kaldı`
    : `Your plan ends in ${daysLabel}`;
  const preheader = `${planName} · ${date}`;

  const loaded = await loadMailCopy('plan-ending-reminder', loc, PLAN_ENDING_REMINDER_DEFAULTS[loc]);
  // No first name: drop the token + its greeting/punctuation (no filler word).
  const hasName = lcHasName(params.firstName);
  const merged = hasName ? loaded : lcDropNameToken(loaded, loc);
  const vars = {
    firstName: hasName ? params.firstName : '',
    planName,
    date,
    daysLeft: daysLabel,
  };
  const copy = deepSubstitute(merged, vars, 'html');
  const copyText = deepSubstitute(merged, vars, 'text');

  const noAutoCharge = NO_AUTO_CHARGE[loc];
  const afterLapse = afterLapseSentence(params.businessCount, loc, params.lapseModules);

  // billingDetails escapes the values itself, so it gets the plain-text copy.
  const rows: BillingDetailRow[] = [
    { label: copyText.labelPlan, value: planName },
    { label: copyText.labelCycle, value: params.cycle === 'yearly' ? copyText.cycleYearly : copyText.cycleMonthly },
    { label: copyText.labelPeriodEnd, value: date },
    { label: copyText.labelDaysLeft, value: daysLabel },
  ];

  const content = lcPage([
    lcHero({
      eyebrow: lastCall ? copy.eyebrow1 : copy.eyebrow7,
      eyebrowTone: lastCall ? 'warn' : 'plain',
      title: copy.title,
      titleSize: 30,
      intro: [copy.intro],
    }),
    lcSection(billingDetails(rows), { padding: '24px 40px 8px' }),
    lcSection(
      `${renderP(escapeHtml(noAutoCharge), { size: 14, color: PULSE.n700 })}${spacer(10)}${renderP(escapeHtml(afterLapse), { size: 14, color: PULSE.n600 })}${spacer(20)}${renderButton({ href: escapeHtml(params.renewUrl), label: copy.cta, variant: 'lime', size: 'lg' })}`,
      { padding: '24px 40px 28px' },
    ),
    lcFootnote(copy.footnote),
  ]);

  const text = [
    lastCall ? copyText.eyebrow1 : copyText.eyebrow7,
    '',
    copyText.title,
    '',
    copyText.intro,
    '',
    billingDetailsText(rows),
    '',
    noAutoCharge,
    afterLapse,
    '',
    `→ ${copyText.cta}: ${params.renewUrl}`,
    '',
    copyText.footnote,
  ].join('\n');

  return {
    subject,
    html: pulseLayout({ subject, preheader, content, footer: { locale: loc } }),
    text,
  };
}
