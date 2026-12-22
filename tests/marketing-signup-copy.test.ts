/**
 * Marketing and sign-up copy that must stay true after the 2026-12-14 pricing
 * change (the free Genel plan, modules bought one by one, the Franchise
 * meeting, the panel's "Google İşletme Profili" page with "Google işletme sağlığı").
 *
 * - llms.txt (built from DB prices, catalogue fallback) states the free
 *   General plan, the module prices, the Franchise meeting and no old plan;
 * - the home FAQ prints no prices (they live in the plan table);
 * - the help center sends the reader to the pricing page for the per-business
 *   price instead of printing an amount (the price is DB data, §15.2);
 * - the Google reviews feature page says the AI analysis needs the AI
 *   analytics module and that review texts are not sent to the AI;
 * - sign-up CTAs use the trial facts, not hand-written variants.
 *
 * Run: npm test
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME_FAQ } from '../src/components/marketing/home/home-faq';
import { STATIC_HELP_ARTICLES } from '../src/lib/help-articles';
import { buildLlmsTxt, catalogLlmsPrices, type LlmsPrices } from '../src/lib/seo/llms-txt';

const root = join(__dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('marketing and sign-up copy', () => {
  it('llms.txt has the free General plan, module prices and the Franchise meeting (catalogue)', () => {
    const llms = buildLlmsTxt(catalogLlmsPrices());
    const flat = llms.replace(/\s+/g, ' ');
    assert.match(llms, /Google profile health/);
    assert.match(flat, /Genel \(General\): free for 1 business, each extra business 499 TL\/month, up to 10 businesses by card\./);
    assert.match(flat, /Franchise: custom price agreed in a meeting, no business limit\./);
    assert.match(flat, /Book a meeting: https:\/\/www\.buaze\.com\/en\/contact\?konu=franchise/);
    assert.match(flat, /each module .* is added one by one for a monthly price/);
    assert.ok(!/Başlangıç|Büyüme|Starter|Growth/.test(llms), 'retired plan name');
    assert.ok(!/Zincir|Scale/.test(llms), 'old plan name');
    assert.ok(!/0 TL\/month/.test(llms), 'a plan shown with a zero price');
    assert.match(llms, /Pulse AI reply drafts 249 TL/);
    assert.ok(!/Google review replies \d/.test(llms), 'Google review replies are not sold as an add-on');
    assert.ok(!/\{\{/.test(llms), 'unfilled placeholder');
    assert.ok(!/\d\n\s*TL/.test(llms), 'a price broken across lines');
    const plansSection = llms.slice(llms.indexOf('## Plans'), llms.indexOf('## Languages'));
    for (const line of plansSection.split('\n')) assert.ok(line.length <= 100, `long line: ${line}`);
  });

  it('llms.txt prints the database prices it is given', () => {
    const base = catalogLlmsPrices();
    const prices: LlmsPrices = {
      plans: base.plans.map((p) => (p.key === 'genel' ? { ...p, extraTry: 599 } : p)),
      addons: [{ key: 'loyalty', nameEn: 'Loyalty card', monthlyTry: 349 }],
    };
    const llms = buildLlmsTxt(prices).replace(/\s+/g, ' ');
    assert.match(llms, /Genel \(General\): free for 1 business, each extra business 599 TL\/month/);
    assert.match(llms, /the loyalty card 349 TL/);
    assert.match(llms, /from 349 TL\/month/);
    assert.ok(!/Pulse AI reply drafts 249 TL/.test(llms));
    // An admin-made priced plan whose extra business is priced unlike the plan is listed on its own.
    const mixed = buildLlmsTxt({
      plans: [
        ...base.plans,
        { key: null, nameTr: 'Ekip', nameEn: 'Team', descriptionEn: 'A priced plan.', monthlyTry: 999, maxBusinesses: 3, extraTry: 450, maxExtra: 6 },
      ],
      addons: [],
    }).replace(/\s+/g, ' ');
    assert.match(mixed, /Ekip \(Team\): 999 TL\/month, 3 businesses/);
    assert.match(mixed, /450 TL\/month each on Ekip \(up to 6\)/);
  });

  it('llms.txt leaves out priced plans without a TL price and still reads without add-ons', () => {
    const base = catalogLlmsPrices();
    const llms = buildLlmsTxt({
      plans: [
        ...base.plans,
        { key: null, nameTr: 'Ekip', nameEn: 'Team', descriptionEn: '-', monthlyTry: 0, maxBusinesses: 3, extraTry: null, maxExtra: 0 },
      ],
      addons: [],
    }).replace(/\s+/g, ' ');
    assert.ok(!/Ekip \(Team\)/.test(llms));
    assert.match(llms, /Franchise: custom price agreed in a meeting/, 'the contact-sales plan has no price and stays');
    assert.match(llms, /Genel \(General\): free/, 'the free base plan stays');
    assert.match(llms, /Module prices are on the pricing page\./);
  });

  it('the home FAQ prints no prices', () => {
    for (const locale of ['tr', 'en'] as const) {
      for (const item of HOME_FAQ[locale]) {
        assert.ok(!/\d\s?(TL|₺)|₺\s?\d|\$\d/.test(item.a), `${locale}: price in "${item.q}"`);
      }
    }
  });

  it('help center explains the free General plan, modules one by one and the Franchise meeting', () => {
    const article = (locale: 'tr' | 'en') =>
      STATIC_HELP_ARTICLES.find((a) => a.slug === 'plans-trial-upgrade' && a.locale === locale)!;
    const text = (locale: 'tr' | 'en') =>
      article(locale).bodyStruct!.sections.flatMap((s) => [...(s.paragraphs ?? []), ...(s.items ?? [])]).join(' ');
    assert.match(text('tr'), /ücretsiz Genel pakette devam eder/);
    assert.match(text('tr'), /Modülleri tek tek eklersiniz/);
    assert.match(text('tr'), /\/tr\/contact\?konu=franchise/);
    assert.match(text('en'), /free General plan/);
    assert.match(text('en'), /You add modules one by one/);
    assert.match(text('en'), /\/en\/contact\?konu=franchise/);
    for (const locale of ['tr', 'en'] as const) {
      assert.ok(!/\d\s?(TL|₺)|₺\s?\d|\$\d/.test(text(locale)), `${locale}: hard-coded price`);
      assert.ok(!/Başlangıç|Büyüme|Starter|Growth/.test(text(locale)), `${locale}: retired plan name`);
    }
  });

  it('the Google reviews feature page explains the health score and the AI gate', () => {
    const page = read('src/app/[locale]/features/google-reviews/page.tsx');
    assert.match(page, /Google işletme sağlığı/);
    assert.match(page, /AI analitik modülü/);
    // The health analysis sends numbers and yes/no facts only. (Reply drafts do
    // send the review they answer, so the sentence is about the analysis.)
    assert.match(page, /Analizde yorum metinleri yapay zekâya gönderilmez/);
    assert.match(page, /The analysis does not send review texts to the AI/);
  });

  it('sign-up CTAs read the trial facts', () => {
    for (const path of [
      'src/components/marketing/heroes/HeroCinematic.tsx',
      'src/components/marketing/home/HomeFinalCta.tsx',
      'src/app/[locale]/auth/register/page.tsx',
      'src/components/auth/RegisterForm.tsx',
      'src/app/[locale]/solutions/qr-generator/page.tsx',
    ]) {
      const src = read(path);
      assert.match(src, /TRIAL_FACTS|trialFactsLine/, `${path} should use TRIAL_FACTS`);
      assert.ok(!/İstediğiniz zaman iptal/i.test(src), `${path}: "cancel any time" copy`);
    }
    assert.match(read('src/components/marketing/MarketingNavbarClient.tsx'), /'Ücretsiz deneyin'/);
  });
});
