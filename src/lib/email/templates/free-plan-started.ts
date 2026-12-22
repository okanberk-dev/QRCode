// "Hesabınız Genel pakette devam ediyor" — sent once when an owner whose trial or
// paid card period ended without payment is moved to the free plan, whatever
// their business count (CLAUDE.md §15.2, src/lib/free-tier-server.ts).
// Sender: sendFreePlanStartedNotice (src/lib/free-plan-notice.ts).
//
// Copy (headings, intros, data note, button) is DB-editable. The two lists
// are rendered in code so they always match the product: what the free plan
// includes comes from FREE_TIER, what turned off from the modules that were
// actually on before the move (freePlanOffItems); no card when none were.

import { PULSE, FONTS } from '../tokens';
import { pulseLayout } from '../layout';
import { escapeHtml } from '../escape';
import { renderButton, renderP, spacer } from '../components';
import { LC_TABLE, lcCard, lcChip, lcDropNameToken, lcFootnote, lcHasName, lcHero, lcPage, lcSection } from './lifecycle-ui';
import { loadMailCopy } from '../copy-loader';
import { deepSubstitute } from '../placeholders';
import { FREE_PLAN_STARTED_DEFAULTS } from './lifecycle-defaults';
import { FREE_TIER } from '@/lib/free-tier';
import { PLAN_MODULES, type PlanModuleField, type PlanModuleKey } from '@/lib/plan-modules-catalog';

export interface FreePlanStartedParams {
  firstName?: string | null;
  /** Why the account moved: the 14-day trial or a paid card period ended. */
  reason: 'trial' | 'plan';
  /** `${appUrl}/${locale}/pricing`. */
  pricingUrl: string;
  /**
   * Plan modules that were on before the move and turned off with it
   * (modulesTurnedOff). Undefined (preview, test mail) lists the modules a
   * trial owner loses; an empty list hides the card.
   */
  offModules?: readonly string[] | null;
}

/**
 * What the free plan turns off, per plan module (CLAUDE.md §5.2; the free plan
 * has no modules): the menu is unpublished, the customer QR page offers
 * Google only, and so on. Pulse AI and AI analytics share a line when both
 * were on.
 */
const OFF_LINES: readonly { keys: readonly PlanModuleKey[]; tr: string; en: string }[] = [
  { keys: ['menu'], tr: 'QR menü: menünüz müşterilere artık gösterilmiyor.', en: 'QR menu: your menu is no longer shown to customers.' },
  {
    keys: ['externalPlatforms'],
    tr: 'QR sayfası: müşterilerinize yalnız Google yorum sayfası sunuluyor; diğer yorum platformları kapandı.',
    en: 'QR page: customers are offered the Google review page only; other review platforms are off.',
  },
  { keys: ['pulseAi', 'aiAnalytics'], tr: 'Pulse AI yanıt taslakları ve AI analitik', en: 'Pulse AI reply drafts and AI analytics' },
  { keys: ['pulseAi'], tr: 'Pulse AI yanıt taslakları', en: 'Pulse AI reply drafts' },
  { keys: ['aiAnalytics'], tr: 'AI analitik', en: 'AI analytics' },
  { keys: ['surveys'], tr: 'Anketler', en: 'Surveys' },
  { keys: ['loyalty'], tr: 'Sadakat kartı', en: 'Loyalty card' },
  {
    keys: ['attendance'],
    tr: 'Mesai takibi (ücretli her üyelikte dahildir; herhangi bir modül eklediğinizde açılır)',
    en: 'Staff hours (included in every paid membership; any module you add turns it on)',
  },
  { keys: ['googleReviews'], tr: 'Google yorumlarına panelden yanıt', en: 'Replying to Google reviews from the panel' },
];

/** The modules a trial owner has on (every module but Google replies, §5.2 defaults). */
const TRIAL_DEFAULT_ON: readonly PlanModuleKey[] = [
  'menu',
  'externalPlatforms',
  'pulseAi',
  'aiAnalytics',
  'surveys',
  'loyalty',
  'attendance',
];

/** The lines for the modules that turned off, in a fixed order (each module named once). */
export function freePlanOffItems(locale: 'tr' | 'en', offModules?: readonly string[] | null): string[] {
  const off = new Set<string>(offModules ?? TRIAL_DEFAULT_ON);
  const items: string[] = [];
  for (const line of OFF_LINES) {
    if (!line.keys.every((k) => off.has(k))) continue;
    items.push(line[locale]);
    for (const k of line.keys) off.delete(k);
  }
  return items;
}

/** The lines a trial owner sees (preview, tests). */
export const FREE_PLAN_OFF_ITEMS: Record<'tr' | 'en', readonly string[]> = {
  tr: freePlanOffItems('tr'),
  en: freePlanOffItems('en'),
};

type ModuleSwitchRow = Partial<Record<PlanModuleField, boolean | null>>;

/**
 * Plan modules switched on in any of the owner's businesses that the free
 * plan (`keep` = its module list) turns off. Read before the move.
 */
export function modulesTurnedOff(rows: readonly ModuleSwitchRow[], keep: readonly string[] = []): PlanModuleKey[] {
  const kept = new Set(keep);
  return PLAN_MODULES.filter((m) => !kept.has(m.key) && rows.some((r) => r[m.field] === true)).map((m) => m.key);
}

/**
 * The owner keeps every business they had (src/lib/free-tier.ts): the first
 * line of the pricing list ("1 işletme dahil") reads as a cut here, so the
 * mail says what really happens instead.
 */
const KEPT_BUSINESSES_LINE = {
  tr: 'İşletmeleriniz açık kalır (yeni işletme eklemek ücretlidir)',
  en: 'Your businesses stay open (adding a new one is paid)',
} as const;

/** What the free plan includes: the pricing page list (FREE_TIER), businesses line first. */
export function freePlanIncludedItems(locale: 'tr' | 'en'): readonly string[] {
  const list = locale === 'en' ? FREE_TIER.featuresEn : FREE_TIER.featuresTr;
  return [KEPT_BUSINESSES_LINE[locale], ...list.slice(1)];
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
  const subject = loc === 'en' ? 'Your account continues on the free General plan' : 'Hesabınız ücretsiz Genel pakette devam ediyor';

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
  const off = freePlanOffItems(loc, params.offModules);

  const content = lcPage([
    lcHero({ eyebrow: copy.eyebrow, title: copy.title, titleSize: 30, intro: [intro] }),
    lcSection(listCard(copy.includedTitle, listRows(included, '✓', PULSE.lime, PULSE.graphite)), {
      padding: '24px 40px 8px',
    }),
    ...(off.length > 0
      ? [lcSection(listCard(copy.offTitle, listRows(off, '–', PULSE.n200, PULSE.n700)), { padding: '16px 40px 8px' })]
      : []),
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
    ...(off.length > 0 ? [`${copyText.offTitle}:`, ...off.map((item) => `• ${item}`), ''] : []),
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
