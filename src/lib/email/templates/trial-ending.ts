import { PULSE, FONTS } from '../tokens';
import { pulseLayout } from '../layout';
import { escapeHtml } from '../escape';
import { renderEyebrow, renderP, renderButton, renderBadge, spacer } from '../components';
import { LC_TABLE, lcPage, lcSection, lcHero, lcTextLink, lcSubLine, lcMapStrings, lcFootnote } from './lifecycle-ui';
import { loadMailCopy } from '../copy-loader';
import { deepSubstitute } from '../placeholders';
import { TRIAL_ENDING_DEFAULTS } from './lifecycle-defaults';
import { afterLapseSentence } from '@/lib/free-tier';
import { formatPlanPrice, planIncludes } from '@/lib/plan-offer';
import { orderPlansForMail, planHighlights, planPeriodLabel, type MailPlan } from '../plan-offer-mail';

export interface TrialEndingParams {
  firstName?: string | null;
  daysLeft: number;
  /** Trial usage proof (2-up stat grid). `growthPct` is accepted but not shown:
   *  a trial has no earlier period to compare with. Any null renders as —. */
  usage: {
    reviews: number | null;
    avgRating: number | null;
    aiReplies: number | null;
    growthPct?: number | null;
  };
  upgradeUrl: string;
  comparisonUrl?: string;
  /**
   * Active plans for this locale (`getActivePlans(locale)`): the mail shows the
   * featured plan first, then the others, with the pricing page's names and
   * bullets and one price for all of the owner's businesses. The sender loads them; empty = no plan cards.
   */
  plans?: readonly MailPlan[];
  /** Businesses of the owner: the prices cover all of them, and so does the sentence about not paying. */
  businessCount?: number;
  /** Modules that would turn off at the trial end, and the ones an admin pinned on (they stay). */
  lapseModules?: { closing: readonly string[]; kept?: readonly string[] } | null;
}

export async function renderTrialEnding(
  params: TrialEndingParams,
  locale: 'tr' | 'en' = 'tr',
): Promise<{ subject: string; html: string; text: string }> {
  const isTr = locale !== 'en';
  const loc: 'tr' | 'en' = isTr ? 'tr' : 'en';
  const days = Math.max(0, params.daysLeft);

  const subject = isTr
    ? `Deneme süreniz ${days} gün sonra bitiyor`
    : `Your trial ends in ${days} day${days === 1 ? '' : 's'}`;
  // Nothing tracked yet (the cron passes 0 / null): no stats card, no stats in
  // the preview line, and the plans follow the headline directly.
  const hasUsage =
    (params.usage.reviews ?? 0) > 0 ||
    (params.usage.avgRating ?? 0) > 0 ||
    (params.usage.aiReplies ?? 0) > 0;
  const avgText =
    params.usage.avgRating != null
      ? params.usage.avgRating.toLocaleString(isTr ? 'tr-TR' : 'en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
      : '—';
  const pick = isTr ? 'Paketinizi seçin, kaldığınız yerden devam edin.' : 'Choose your plan and carry on where you left off.';
  const preheader = !hasUsage
    ? pick
    : isTr
      ? `${params.usage.reviews ?? 0} müşteri puanı, ortalama ${avgText}. ${pick}`
      : `${params.usage.reviews ?? 0} customer ratings, ${avgText} on average. ${pick}`;

  const baseAppUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.buaze.com';
  const comparisonUrl = params.comparisonUrl ?? `${baseAppUrl}/${loc}/pricing`;

  // DB-driven override + placeholder substitution. `${firstName}`,
  // `${restaurantName}`, `${daysLeft}` admin tarafından kullanılabilir.
  const loaded = await loadMailCopy('trial-ending', locale, TRIAL_ENDING_DEFAULTS[loc]);
  // EN singular: "${daysLeft} days left" must read "1 day left" (the subject
  // already does). Done on the raw copy so admin overrides get it too.
  const merged = !isTr && days === 1
    ? lcMapStrings(loaded, (s) => s.replace(/\$\{daysLeft\}(\s+)days\b/gi, '${daysLeft}$1day'))
    : loaded;
  const vars = {
    firstName: params.firstName || (isTr ? 'orada' : 'there'),
    daysLeft: days,
    // restaurantName param'da yok; future-proof olarak whitelist'te tutuluyor
    // ama vars'a boş gelir — kullanılırsa empty string substitute olur.
    restaurantName: '',
  };
  const copy = deepSubstitute(merged, vars, 'html');
  const copyText = deepSubstitute(merged, vars, 'text');

  // Usage proof — 2x2 grid: reviews | average on top, AI replies across the
  // bottom row. (A 4-up row left ~95px per cell and clipped 7-digit counts.)
  const stats = [
    { v: params.usage.reviews?.toString() ?? '—', k: copy.statReviews },
    { v: avgText, k: copy.statAvg },
    { v: params.usage.aiReplies?.toString() ?? '—', k: copy.statAi },
  ];
  const statValue = (s: { v: string; k: string }) => `
        <div class="bz-price-mobile" style="font-family:${FONTS.heading};font-size:30px;font-weight:600;letter-spacing:-0.025em;color:${PULSE.graphite};line-height:1.05;">${escapeHtml(s.v)}</div>
        <div style="margin-top:6px;font-family:${FONTS.body};font-size:12px;line-height:1.4;color:${PULSE.n500};">${s.k}</div>`;
  const statGrid = `
    <table ${LC_TABLE} width="100%" style="width:100%;">
      <tr>
        <td valign="top" width="50%" style="width:50%;padding:0 14px 18px 0;border-right:1px solid ${PULSE.line};border-bottom:1px solid ${PULSE.line};">${statValue(stats[0])}</td>
        <td valign="top" width="50%" style="width:50%;padding:0 0 18px 14px;border-bottom:1px solid ${PULSE.line};">${statValue(stats[1])}</td>
      </tr>
      <tr>
        <td valign="top" colspan="2" style="padding:18px 0 0;">${statValue(stats[2])}</td>
      </tr>
    </table>`;

  // Plan cards — full-width "pricing rows", one per plan, stacked. Side-by-side
  // cards were never reliably equal-height and overflowed phones once the
  // <style> block was stripped; a single card is one cell, robust either way.
  // Inside: [badge + title | price + period] on one line, bullets underneath.
  // The inner cells carry stack-col so phones read title → price → bullets.
  // The badge sits above the title (Gmail / Outlook drop position:absolute).
  const businesses = Math.max(1, params.businessCount ?? 1);
  const closing = params.lapseModules?.closing ?? [];
  // "Everything from your trial stays on": only on a plan that has every module on now.
  const keepsAll = (plan: MailPlan) => plan.isFeatured && closing.every((key) => planIncludes(plan, key));
  const planCard = (plan: MailPlan) => {
    const featured = plan.isFeatured;
    const { base, items } = planHighlights(plan.features, 3);
    const bulletColor = featured ? PULSE.n700 : PULSE.n600;
    const bullets = items.map((item) => `
              <tr>
                <td valign="top" width="18" style="width:18px;padding:3px 8px 3px 0;font-family:${FONTS.body};font-size:13px;line-height:1.5;color:${PULSE.graphite};">✓</td>
                <td valign="top" style="padding:3px 0;font-family:${FONTS.body};font-size:13px;line-height:1.5;color:${bulletColor};">${escapeHtml(item)}</td>
              </tr>`).join('');
    return `
    <table ${LC_TABLE} width="100%" style="width:100%;border-collapse:separate;">
      <tr>
        <td style="background:${featured ? PULSE.limeSoft : PULSE.pure};border:${featured ? `2px solid ${PULSE.graphite}` : `1px solid ${PULSE.n200}`};border-radius:14px;padding:${featured ? '18px 15px' : '19px 16px'};">
          <table ${LC_TABLE} width="100%" class="stack-row" style="width:100%;">
            <tr>
              <td class="stack-col" valign="middle" style="padding:0 8px 0 0;">
                ${keepsAll(plan) ? `<div style="margin-bottom:8px;">${renderBadge({ text: copy.featuredBadge, variant: 'lime-on-dark' })}</div>` : ''}
                <div style="font-family:${FONTS.heading};font-size:17px;font-weight:600;line-height:1.3;color:${PULSE.graphite};">${escapeHtml(plan.name)}</div>
              </td>
              <td class="stack-col" valign="middle" align="right" style="padding:0;text-align:right;">
                <div class="bz-price-mobile" style="font-family:${FONTS.heading};font-size:26px;font-weight:600;letter-spacing:-0.02em;line-height:1.1;color:${PULSE.graphite};">${escapeHtml(formatPlanPrice(plan, loc, businesses))}</div>
                <div style="margin-top:3px;font-family:${FONTS.body};font-size:12px;line-height:1.4;color:${featured ? PULSE.n600 : PULSE.n500};">${escapeHtml(planPeriodLabel(businesses, loc))}</div>
              </td>
            </tr>
            <tr>
              <td class="stack-col" colspan="2" valign="top" style="padding:12px 0 0;">
                ${base ? renderP(escapeHtml(base), { size: 13, color: PULSE.n500 }) : ''}
                ${bullets ? `<table ${LC_TABLE} width="100%" style="width:100%;${base ? 'margin-top:4px;' : ''}">${bullets}</table>` : ''}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>`;
  };
  const plans = orderPlansForMail(params.plans ?? [], businesses);
  const planCards = plans.map(planCard).join(spacer(12));
  const lapse = afterLapseSentence(businesses, loc, params.lapseModules);

  const content = lcPage([
    lcHero({
      eyebrow: copy.eyebrow,
      eyebrowTone: 'warn',
      title: `${copy.titleA}${lcSubLine(copy.titleB, 32, `color:${PULSE.n400};`)}`,
      titleSize: 32,
    }),
    ...(hasUsage
      ? [lcSection(
          `<div class="bz-roi-card" style="background:${PULSE.n50};border:1px solid ${PULSE.line};border-radius:16px;padding:26px 22px;">
            ${renderEyebrow(copy.usageEyebrow)}
            ${spacer(18)}
            ${statGrid}
          </div>`,
          { padding: '24px 40px 8px' },
        )]
      : []),
    lcSection(
      `${planCards ? `${renderEyebrow(copy.plansEyebrow)}${spacer(14)}${planCards}${spacer(16)}` : ''}
       ${renderP(copy.carryNote, { size: 13, color: PULSE.n700 })}
       ${spacer(6)}
       ${renderP(copy.paymentNote, { size: 13, color: PULSE.n500 })}`,
      { padding: hasUsage ? '32px 40px 8px' : '28px 40px 8px' },
    ),
    lcSection(
      `${renderButton({ href: escapeHtml(params.upgradeUrl), label: copy.cta, size: 'lg' })}${spacer(6)}${lcTextLink(comparisonUrl, copy.comparisonLink)}`,
      { padding: '24px 40px 28px' },
    ),
    lcFootnote(lapse),
  ]);

  const html = pulseLayout({
    subject,
    preheader,
    content,
    // Inline wrap guard: "FATURALANDIRMA" is a ~150px unbreakable word that
    // would otherwise stretch the shell on clients that strip <style> (320px).
    eyebrow: `<span style="overflow-wrap:anywhere;word-break:break-word;">${copy.headerEyebrow}</span>`,
    footer: { locale, unsubText: isTr ? 'Faturalandırma maillerini ayarlamak için' : 'To adjust billing emails' },
  });
  const textStats = hasUsage ? stats.filter((s) => s.v !== '—').map((s) => `${s.v} ${s.k}`).join(', ') : '';
  const textPlans = plans
    .map((p) => {
      const { items } = planHighlights(p.features, 3);
      const head = `${p.name}: ${formatPlanPrice(p, loc, businesses)} ${planPeriodLabel(businesses, loc)}${keepsAll(p) ? `\n${copyText.featuredBadge}` : ''}`;
      return [head, ...items.map((i) => `  - ${i}`)].join('\n');
    })
    .join('\n');
  const text = [
    `${copyText.titleA}\n${copyText.titleB}`,
    textStats,
    textPlans,
    `${copyText.carryNote}\n${copyText.paymentNote}`,
    `${copyText.cta} ${params.upgradeUrl}\n${copyText.comparisonLink}: ${comparisonUrl}`,
    lapse,
  ]
    .filter(Boolean)
    .join('\n\n');
  return { subject, html, text };
}
