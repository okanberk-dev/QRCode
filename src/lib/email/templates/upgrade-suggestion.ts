import { PULSE, FONTS } from '../tokens';
import { pulseLayout } from '../layout';
import { escapeHtml } from '../escape';
import { renderButton } from '../components';
import { LC_TABLE, lcPage, lcSection, lcHero, lcChip, lcCard, lcFootnote, lcHasName, lcDropNameToken } from './lifecycle-ui';
import { loadMailCopy } from '../copy-loader';
import { deepSubstitute } from '../placeholders';
import { UPGRADE_SUGGESTION_DEFAULTS } from './lifecycle-defaults';
import { planPeriodLabel, type UpgradeOffer } from '../plan-offer-mail';

export interface UpgradeSuggestionParams {
  firstName?: string | null;
  restaurantName: string;
  /** All QR ratings of the business (CLAUDE.md §58 "Puan"). */
  feedbackCount: number;
  pricingUrl: string;
  /**
   * The suggested plan (pickUpgradeOffer): name, price and the pricing-page
   * bullets it adds. The lifecycle rule only sends with an offer; without one
   * the mail shows no plan card.
   */
  offer?: UpgradeOffer | null;
}

// Lifecycle email — Genel paketteki (ücretsiz ya da modül alan) sahip + ≥50
// puan → tek modül önerisi, önce Pulse AI (CLAUDE.md §21.34, §15.2). Cooldown: 30 gün.

export async function renderUpgradeSuggestion(
  params: UpgradeSuggestionParams,
  locale: 'tr' | 'en' = 'tr',
): Promise<{ subject: string; html: string; text: string }> {
  const isTr = locale !== 'en';
  const loc: 'tr' | 'en' = isTr ? 'tr' : 'en';
  const offer = params.offer ?? null;
  const count = params.feedbackCount.toLocaleString(isTr ? 'tr-TR' : 'en-US');
  const subject = offer
    ? offer.kind === 'module'
      ? isTr
        ? `${params.restaurantName} için ${offer.name}`
        : `${offer.name} for ${params.restaurantName}`
      : isTr
        ? `${offer.name} paketi ${params.restaurantName} için neler açar`
        : `What ${offer.name} adds for ${params.restaurantName}`
    : isTr
      ? `${params.restaurantName} için bir üst paket`
      : `The next plan for ${params.restaurantName}`;
  const preheader = offer
    ? isTr
      ? `${count} müşteri puanı topladınız. ${offer.name}: ${offer.price} / ay.`
      : `You have collected ${count} customer ratings. ${offer.name}: ${offer.price} / mo.`
    : isTr
      ? `${count} müşteri puanı topladınız.`
      : `You have collected ${count} customer ratings.`;

  const inlineDefault = UPGRADE_SUGGESTION_DEFAULTS[isTr ? 'tr' : 'en'];

  const loaded = await loadMailCopy('upgrade-suggestion', locale, inlineDefault);
  // No first name: drop the token + its greeting/punctuation (no filler word).
  const hasName = lcHasName(params.firstName);
  const merged = hasName ? loaded : lcDropNameToken(loaded, locale);
  const vars = {
    firstName: hasName ? params.firstName : '',
    restaurantName: params.restaurantName,
    feedbackCount: count,
  };
  const copy = deepSubstitute(merged, vars, 'html');
  const copyText = deepSubstitute(merged, vars, 'text');

  // Dark hero → plan card (name, price, business count, the bullets the plan
  // adds — the same lines as the pricing page) → lime CTA.
  const gainRows = (offer?.gains ?? []).map((g, i) => `
    <tr>
      <td valign="top" width="40" style="width:40px;padding:14px 12px 14px 0;${i > 0 ? `border-top:1px solid ${PULSE.n200};` : ''}">${lcChip('✓', { size: 28, bg: PULSE.lime, fg: PULSE.graphite, fontSize: 13, radius: 8 })}</td>
      <td valign="middle" style="padding:14px 0;${i > 0 ? `border-top:1px solid ${PULSE.n200};` : ''}font-family:${FONTS.body};font-size:14px;font-weight:500;line-height:1.55;color:${PULSE.n800};">${escapeHtml(g)}</td>
    </tr>`).join('');
  const planHead = offer
    ? `<table ${LC_TABLE} width="100%" class="stack-row" style="width:100%;border-bottom:1px solid ${PULSE.n200};">
        <tr>
          <td class="stack-col" valign="middle" style="padding:16px 8px 14px 0;font-family:${FONTS.heading};font-size:18px;font-weight:600;line-height:1.3;color:${PULSE.graphite};">${escapeHtml(offer.name)}</td>
          <td class="stack-col" valign="middle" align="right" style="padding:16px 0 14px;text-align:right;">
            <div class="bz-price-mobile" style="font-family:${FONTS.heading};font-size:24px;font-weight:600;letter-spacing:-0.02em;line-height:1.1;color:${PULSE.graphite};">${escapeHtml(offer.price)}</div>
            <div style="margin-top:3px;font-family:${FONTS.body};font-size:12px;line-height:1.4;color:${PULSE.n500};">${escapeHtml(planPeriodLabel(offer.maxBusinesses, loc, offer.perBusiness))}</div>
          </td>
        </tr>
      </table>`
    : '';

  const content = lcPage([
    lcHero({
      eyebrow: copy.eyebrow,
      eyebrowColor: PULSE.lime,
      title: copy.title,
      titleSize: 34,
      titleColor: PULSE.pure,
      intro: [copy.intro],
      introColor: PULSE.n300,
      bg: PULSE.graphite,
      ecg: 'lime',
    }),
    ...(offer
      ? [lcSection(
          lcCard(`${planHead}<table ${LC_TABLE} width="100%">${gainRows}</table>`, { padding: '6px 20px' }),
          { padding: '32px 40px 8px' },
        )]
      : []),
    lcSection(renderButton({ href: escapeHtml(params.pricingUrl), label: copy.cta, variant: 'lime', size: 'lg' }), { padding: '28px 40px 36px' }),
    lcFootnote(copy.footnote),
  ]);

  const text = [
    copyText.eyebrow,
    '',
    copyText.title,
    '',
    copyText.intro,
    ...(offer
      ? ['', `${offer.name}: ${offer.price} ${planPeriodLabel(offer.maxBusinesses, loc, offer.perBusiness)}`, ...offer.gains.map((g) => `• ${g}`)]
      : []),
    '',
    `→ ${copyText.cta}: ${params.pricingUrl}`,
    '',
    copyText.footnote,
  ].join('\n');

  return {
    subject,
    html: pulseLayout({ subject, preheader, content, footer: { locale } }),
    text,
  };
}
