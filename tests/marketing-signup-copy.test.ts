/**
 * Marketing and sign-up copy that must stay true (CLAUDE.md §15.2: Standart and
 * Premium, free use without a payment, the Franchise meeting; the panel's "Google İşletme Profili" page with "Google işletme sağlığı").
 *
 * - llms.txt (built from DB prices, catalogue fallback) states both paid plans,
 *   free use, the Franchise meeting and no old plan;
 * - the home FAQ prints no prices (they live in the plan table);
 * - the help center sends the reader to the pricing page for the per-business
 *   price instead of printing an amount (the price is DB data, §15.2);
 * - the Google reviews feature page names the plans with the AI
 *   analysis and says that review texts are not sent to the AI;
 * - no public source tells the old story (Genel, single modules) or types a
 *   plan price into its copy;
 * - sign-up CTAs use the trial facts, not hand-written variants.
 *
 * Run: npm test
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { HOME_FAQ } from '../src/components/marketing/home/home-faq';
import { STATIC_HELP_ARTICLES } from '../src/lib/help-articles';
import { buildLlmsTxt, catalogLlmsPrices, type LlmsPrices } from '../src/lib/seo/llms-txt';

const root = join(__dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

/** Every file of the public site: marketing pages and components, help, glossary, llms. */
function publicSources(): string[] {
  const skip = /\[locale\]\/(dashboard|onboarding)\//;
  const files: string[] = ['src/lib/help-articles.ts', 'src/lib/glossary.ts'];
  for (const dir of ['src/app/[locale]', 'src/components/marketing', 'src/components/product-scenes', 'src/lib/seo']) {
    for (const file of readdirSync(join(root, dir), { recursive: true, encoding: 'utf8' })) {
      const path = `${dir}/${file.replace(/\\/g, '/')}`;
      if (/\.tsx?$/.test(path) && !skip.test(path)) files.push(path);
    }
  }
  return files;
}

describe('marketing and sign-up copy', () => {
  it('llms.txt has both paid plans, free use and the Franchise meeting (catalogue)', () => {
    const llms = buildLlmsTxt(catalogLlmsPrices());
    const flat = llms.replace(/\s+/g, ' ');
    assert.match(llms, /Google profile health/);
    assert.match(flat, /Standart \(Standard\): 600 TL\/month, 1 business\./);
    assert.match(flat, /Premium: 900 TL\/month, 1 business\./);
    assert.match(flat, /Extra businesses can be added: 500 TL\/month each on Standart \(up to 9\) and 500 TL\/month each on Premium \(up to 9\)/);
    assert.match(flat, /Franchise: custom price agreed in a meeting, no business limit\./);
    assert.match(flat, /Book a meeting: https:\/\/www\.buaze\.com\/en\/contact\?konu=franchise/);
    assert.match(flat, /Without a payment the account is not closed: it continues with free use/);
    assert.match(flat, /Modules are not sold on their own/);
    assert.ok(!/Başlangıç|Büyüme|Starter|Growth|Zincir|Scale|Genel|General plan/.test(llms), 'retired plan name');
    assert.ok(!/\b0 TL/.test(llms), 'a plan shown with a zero price');
    assert.ok(!/\{\{/.test(llms), 'unfilled placeholder');
    assert.ok(!/\d\n\s*TL/.test(llms), 'a price broken across lines');
    const plansSection = llms.slice(llms.indexOf('## Plans'), llms.indexOf('## Languages'));
    for (const line of plansSection.split('\n')) assert.ok(line.length <= 100, `long line: ${line}`);
  });

  it('llms.txt prints the database prices it is given and leaves out plans without a TL price', () => {
    const base = catalogLlmsPrices();
    const team = { key: null, nameTr: 'Ekip', nameEn: 'Team', descriptionEn: 'A priced plan.', maxBusinesses: 3, extraTry: 450, maxExtra: 6 };
    const prices: LlmsPrices = {
      plans: [...base.plans.map((p) => (p.key === 'standard' ? { ...p, monthlyTry: 650 } : p)), { ...team, monthlyTry: 999 }],
    };
    const llms = buildLlmsTxt(prices).replace(/\s+/g, ' ');
    assert.match(llms, /Standart \(Standard\): 650 TL\/month/);
    assert.match(llms, /Ekip \(Team\): 999 TL\/month, 3 businesses/);
    assert.match(llms, /450 TL\/month each on Ekip \(up to 6\)/);
    const unpriced = buildLlmsTxt({ plans: [...base.plans, { ...team, monthlyTry: 0 }] });
    assert.ok(!/Ekip \(Team\)/.test(unpriced));
    assert.match(unpriced, /Franchise: custom price agreed in a meeting/, 'the contact-sales plan has no price and stays');
  });

  it('the home FAQ prints no prices', () => {
    for (const locale of ['tr', 'en'] as const) {
      for (const item of HOME_FAQ[locale]) {
        assert.ok(!/\d\s?(TL|₺)|₺\s?\d|\$\d/.test(item.a), `${locale}: price in "${item.q}"`);
      }
    }
  });

  it('help center explains the two plans, free use and the Franchise meeting', () => {
    const article = (locale: 'tr' | 'en') =>
      STATIC_HELP_ARTICLES.find((a) => a.slug === 'plans-trial-upgrade' && a.locale === locale)!;
    const text = (locale: 'tr' | 'en') =>
      article(locale).bodyStruct!.sections.flatMap((s) => [...(s.paragraphs ?? []), ...(s.items ?? [])]).join(' ');
    assert.match(text('tr'), /\*\*Standart:\*\*/);
    assert.match(text('tr'), /\*\*Premium:\*\*/);
    assert.match(text('tr'), /Hesabınız kapanmaz, ücretsiz kullanımla devam eder/);
    assert.match(text('tr'), /\/tr\/contact\?konu=franchise/);
    assert.match(text('en'), /\*\*Standard:\*\*/);
    assert.match(text('en'), /\*\*Premium:\*\*/);
    assert.match(text('en'), /Your account is not closed; it continues with free use/);
    assert.match(text('en'), /\/en\/contact\?konu=franchise/);
    for (const locale of ['tr', 'en'] as const) {
      assert.ok(!/\d\s?(TL|₺)|₺\s?\d|\$\d/.test(text(locale)), `${locale}: hard-coded price`);
    }
  });

  it('no public text tells the old story (Genel, single modules, membership)', () => {
    const OLD =
      /Genel pak|Genel plan|General plan|add-on module|modülleri tek tek|modules? one by one|modül olarak eklen|ayrı bir modül|separate module|ücretli her üyeli|paid membership|Başlangıç paket|Büyüme paket/i;
    for (const path of publicSources()) {
      assert.ok(!OLD.test(read(path)), `${path}: ${read(path).match(OLD)?.[0]}`);
    }
  });

  it('the blog migration takes the retired packages out of the posts that named them', () => {
    const sql = read('prisma/migrations/20261226100000_blog_plan_names/migration.sql');
    const updates = [...sql.matchAll(/replace\("content", \$bz\$([\s\S]+?)\$bz\$, \$bz\$([\s\S]+?)\$bz\$\)/g)];
    assert.equal(updates.length, 4);
    const posts = [
      read('prisma/migrations/20261204090000_blog_product_guides/migration.sql'),
      read('prisma/migrations/20261205090000_blog_product_guides_2/migration.sql'),
    ].join('\n');
    for (const [, before, after] of updates) {
      assert.ok(posts.includes(before), `not in a seeded post: ${before}`);
      assert.ok(!/Başlangıç|Büyüme|Zincir|Starter|Growth|Scale/.test(after), after);
    }
  });

  it('no public source types a plan price into its copy', () => {
    for (const path of publicSources()) {
      const hit = read(path)
        .split('\n')
        // Comments may show an example of the formatted price.
        .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
        .find((line) => /₺\s?(600|900|500)\b|\b(600|900|6\.000|9\.000) (TL|lira)|\$(12|18|120|180)\b/.test(line));
      assert.equal(hit, undefined, `${path}: ${hit}`);
    }
  });

  it('the Google reviews feature page explains the health score and the AI gate', () => {
    const page = read('src/app/[locale]/features/google-reviews/page.tsx');
    assert.match(page, /Google işletme sağlığı/);
    assert.match(page, /“AI ile analiz et” Premium ve Franchise paketlerindedir/);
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
