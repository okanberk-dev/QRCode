/**
 * Marketing and sign-up copy that must stay true after the 2026-12 pricing
 * change (extra business 500 TL/month in every plan, paid module add-ons,
 * the panel's "Google İşletme Profili" page with "Google işletme sağlığı").
 *
 * - llms.txt (built from DB prices, catalogue fallback) states the extra-business
 *   and module prices and no old one;
 * - the home FAQ prints no prices (they live in the plan table);
 * - the help center sends the reader to the pricing page for the extra-business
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
  it('llms.txt has the current extra-business price (catalogue)', () => {
    const llms = buildLlmsTxt(catalogLlmsPrices());
    assert.match(llms, /500 TL\/month each/);
    assert.ok(!/249 TL\/month each/.test(llms), 'old 249 TL extra-business price');
    assert.ok(!/199 TL\/month each/.test(llms), 'old 199 TL extra-business price');
    assert.match(llms, /Google profile health/);
    assert.match(llms, /Başlangıç \(Starter\): 499 TL\/month, 1 business\./);
    assert.match(llms, /Zincir \(Scale\): 2,499 TL\/month, 10 businesses\./);
    assert.match(llms, /\(3, 9 and 30 businesses in total\)/);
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
      plans: base.plans.map((p) => (p.key === 'growth' ? { ...p, monthlyTry: 1199, extraTry: 450 } : p)),
      addons: [{ key: 'loyalty', nameEn: 'Loyalty card', monthlyTry: 349 }],
    };
    const llms = buildLlmsTxt(prices).replace(/\s+/g, ' ');
    assert.match(llms, /Büyüme \(Growth\): 1,199 TL\/month, 3 businesses/);
    assert.match(llms, /Growth 1,199 TL\/month/);
    assert.match(llms, /450 TL\/month each on Büyüme/);
    assert.match(llms, /extra businesses are priced per plan/);
    assert.match(llms, /the loyalty card 349 TL/);
    assert.match(llms, /from 349 TL\/month/);
    assert.ok(!/Pulse AI reply drafts 249 TL/.test(llms));
  });

  it('llms.txt leaves out plans without a TL price and still reads without add-ons', () => {
    const base = catalogLlmsPrices();
    const llms = buildLlmsTxt({
      plans: base.plans.map((p) => (p.key === 'scale' ? { ...p, monthlyTry: 0 } : p)),
      addons: [],
    }).replace(/\s+/g, ' ');
    assert.ok(!/Zincir \(Scale\)/.test(llms));
    assert.match(llms, /Module prices are on the pricing page\./);
    assert.match(llms, /to every plan for 500 TL\/month each: up to 2 on Başlangıç and up to 6 on Büyüme/);
    const noScaleExtras = buildLlmsTxt({
      plans: base.plans.map((p) => (p.key === 'scale' ? { ...p, extraTry: null } : p)),
      addons: [],
    }).replace(/\s+/g, ' ');
    assert.match(noScaleExtras, /to Başlangıç and Büyüme for 500 TL\/month each/);
  });

  it('the home FAQ prints no prices', () => {
    for (const locale of ['tr', 'en'] as const) {
      for (const item of HOME_FAQ[locale]) {
        assert.ok(!/\d\s?(TL|₺)|₺\s?\d|\$\d/.test(item.a), `${locale}: price in "${item.q}"`);
      }
    }
  });

  it('help center points to the pricing page for the extra-business price', () => {
    const article = (locale: 'tr' | 'en') =>
      STATIC_HELP_ARTICLES.find((a) => a.slug === 'plans-trial-upgrade' && a.locale === locale)!;
    const text = (locale: 'tr' | 'en') =>
      article(locale).bodyStruct!.sections.flatMap((s) => [...(s.paragraphs ?? []), ...(s.items ?? [])]).join(' ');
    assert.match(text('tr'), /ek işletmenin aylık fiyatı fiyatlandırma sayfasındadır/);
    assert.match(text('en'), /price of each extra business is on the pricing page/);
    for (const locale of ['tr', 'en'] as const) {
      assert.ok(!/\d\s?(TL|₺)|₺\s?\d|\$\d/.test(text(locale)), `${locale}: hard-coded price`);
    }
  });

  it('the Google reviews feature page explains the health score and the AI gate', () => {
    const page = read('src/app/[locale]/features/google-reviews/page.tsx');
    assert.match(page, /Google işletme sağlığı/);
    assert.match(page, /AI analitik modülü/);
    assert.match(page, /Google yorum metinleri yapay zekâya gönderilmez/);
    assert.match(page, /Google review texts are not sent to the AI/);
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
