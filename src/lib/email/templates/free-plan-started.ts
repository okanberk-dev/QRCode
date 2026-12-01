// "Hesabınız ücretsiz pakete geçti" — sent once when an owner whose trial or
// paid card period ended without payment, and who has at most one business,
// is moved to the free plan (CLAUDE.md §15.2, src/lib/free-tier-server.ts).
// Sender: sendFreePlanStartedNotice (src/lib/free-plan-notice.ts).
//
// Copy (headings, intros, data note, button) is DB-editable. The two lists
// are rendered in code so they always match the product: what the free plan
// includes comes from FREE_TIER, what turned off from FREE_PLAN_OFF_ITEMS.

import { PULSE, FONTS } from '../tokens';
import { pulseLayout } from '../layout';
import { escapeHtml } from '../escape';
import { renderButton, renderP, spacer } from '../components';
import { LC_TABLE, lcCard, lcChip, lcDropNameToken, lcFootnote, lcHasName, lcHero, lcPage, lcSection } from './lifecycle-ui';
import { loadMailCopy } from '../copy-loader';
import { deepSubstitute } from '../placeholders';
import { FREE_PLAN_STARTED_DEFAULTS } from './lifecycle-defaults';
import { FREE_TIER } from '@/lib/free-tier';

export interface FreePlanStartedParams {
  firstName?: string | null;
  /** Why the account moved: the 14-day trial or a paid card period ended. */
  reason: 'trial' | 'plan';
  /** `${appUrl}/${locale}/pricing`. */
  pricingUrl: string;
}

/**
 * What the free plan turns off (its plan modules are all off, CLAUDE.md
 * §5.2): the menu is unpublished, the customer QR page offers Google only.
 */
export const FREE_PLAN_OFF_ITEMS: Record<'tr' | 'en', readonly string[]> = {
  tr: [
    'QR menü: menünüz müşterilere artık gösterilmiyor.',
    'QR sayfası: müşterilerinize yalnız Google yorum sayfası sunuluyor; diğer yorum platformları kapandı.',
    'Pulse AI yanıt taslakları ve AI analitik',
    'Anketler',
    'Sadakat kartı',
  ],
  en: [
    'QR menu: your menu is no longer shown to customers.',
    'QR page: customers are offered the Google review page only; other review platforms are off.',
    'Pulse AI reply drafts and AI analytics',
    'Surveys',
    'Loyalty card',
  ],
};

/** What the free plan includes, from FREE_TIER (the pricing page list). */
export function freePlanIncludedItems(locale: 'tr' | 'en'): readonly string[] {
  return locale === 'en' ? FREE_TIER.featuresEn : FREE_TIER.featuresTr;
}

function listRows(items: readonly string[], chip: string, chipBg: string, chipFg: string): string {
  return items
    .map(
      (item, i) => `
    <tr>
      <td valign="top" width="36" style="width:36px;padding:10px 10px 10px 0;${i > 0 ? `border-top:1px solid ${PULSE.n200};` : ''}">${lcChip(chip, { size: 24, bg: chipBg, fg: chipFg, fontSize: 12, radius: 7 })}</td>
      <td valign="middle" style="padding:10px 0;${i > 0 ? `border-top:1px solid ${PULSE.n200};` : ''}font-family:${FONTS.body};font-size:14px;line-height:1.55;color:${PULSE.n800};">${escapeHtml(item)}</td>
    </tr>`,
    )
    .join('');
}

function listCard(title: string, rows: string): string {
  return lcCard(
    `<div style="font-family:${FONTS.heading};font-size:16px;font-weight:600;line-height:1.35;color:${PULSE.graphite};padding:10px 0 4px;">${title}</div><table ${LC_TABLE} width="100%" style="width:100%;">${rows}</table>`,
    { padding: '8px 20px 10px' },
  );
}

export async function renderFreePlanStarted(
  params: FreePlanStartedParams,
  locale: 'tr' | 'en' = 'tr',
): Promise<{ subject: string; html: string; text: string }> {
  const loc: 'tr' | 'en' = locale === 'en' ? 'en' : 'tr';
  const subject = loc === 'en' ? 'Your account moved to the free plan' : 'Hesabınız ücretsiz pakete geçti';

  const loaded = await loadMailCopy('free-plan-started', loc, FREE_PLAN_STARTED_DEFAULTS[loc]);
  // No first name: drop the token + its greeting/punctuation (no filler word).
  const hasName = lcHasName(params.firstName);
  const merged = hasName ? loaded : lcDropNameToken(loaded, loc);
  const vars = { firstName: hasName ? params.firstName : '' };
  const copy = deepSubstitute(merged, vars, 'html');
  const copyText = deepSubstitute(merged, vars, 'text');

  const intro = params.reason === 'trial' ? copy.introTrial : copy.introPlan;
  const introText = params.reason === 'trial' ? copyText.introTrial : copyText.introPlan;
  const included = freePlanIncludedItems(loc);
  const off = FREE_PLAN_OFF_ITEMS[loc];

  const content = lcPage([
    lcHero({ eyebrow: copy.eyebrow, title: copy.title, titleSize: 30, intro: [intro] }),
    lcSection(listCard(copy.includedTitle, listRows(included, '✓', PULSE.lime, PULSE.graphite)), {
      padding: '24px 40px 8px',
    }),
    lcSection(listCard(copy.offTitle, listRows(off, '–', PULSE.n200, PULSE.n700)), { padding: '16px 40px 8px' }),
    lcSection(
      `${renderP(copy.dataNote, { size: 14, color: PULSE.n700 })}${spacer(20)}${renderButton({ href: escapeHtml(params.pricingUrl), label: copy.cta, variant: 'lime', size: 'lg' })}`,
      { padding: '24px 40px 28px' },
    ),
    lcFootnote(copy.footnote),
  ]);

  const text = [
    copyText.eyebrow,
    '',
    copyText.title,
    '',
    introText,
    '',
    `${copyText.includedTitle}:`,
    ...included.map((item) => `• ${item}`),
    '',
    `${copyText.offTitle}:`,
    ...off.map((item) => `• ${item}`),
    '',
    copyText.dataNote,
    '',
    `→ ${copyText.cta}: ${params.pricingUrl}`,
    '',
    copyText.footnote,
  ].join('\n');

  return {
    subject,
    html: pulseLayout({ subject, preheader: introText, content, footer: { locale: loc } }),
    text,
  };
}
