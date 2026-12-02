/**
 * Marketing and sign-up copy that must stay true after the 2026-12 pricing
 * change (extra business 500 TL/month in every plan, paid module add-ons,
 * the panel's "Google İşletme Profili" page with "Google işletme sağlığı").
 *
 * - llms.txt states the new extra-business price and no old one;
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

const root = join(__dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('marketing and sign-up copy', () => {
  it('llms.txt has the current extra-business price', () => {
    const llms = read('public/llms.txt');
    assert.match(llms, /500 TL\/month each/);
    assert.ok(!/249 TL/.test(llms), 'old 249 TL extra-business price');
    assert.ok(!/199 TL\/month each/.test(llms), 'old 199 TL extra-business price');
    assert.match(llms, /Google profile health/);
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
