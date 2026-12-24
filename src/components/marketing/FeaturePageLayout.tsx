import Link from 'next/link';
import type { ReactNode } from 'react';
import FaqList from '@/components/marketing/commercial/FaqList';
import { AnswerBlock, ClosingPanel, LinkCards, PhotoHero, PulseSteps, type Crumb } from '@/components/marketing/ritim/blocks';
import { FEATURE_IMAGE, SECTOR_IMAGE, type SiteImageName } from '@/components/marketing/ritim/media';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import { jsonLdString } from '@/lib/seo/json-ld';
import { buildFeaturePageJsonLd } from '@/lib/seo/feature-schema';
import { RELATED_SOLUTIONS_LIST, SECTOR_COUNT } from '@/lib/related-solutions';
import { SUPPORT_EMAIL, SUPPORT_HOURS, TRIAL_FACTS, trialFactsLine } from '@/lib/company-constants';
import { getActivePlans } from '@/lib/subscription-plans';
import { businessLimitsSentence } from '@/lib/plan-catalog';
import {
  cheapestPlanFor,
  formatMoney,
  formatPlanPrice,
  joinPlanNames,
  plansFor,
  type OfferQuery,
} from '@/lib/plan-offer';
import RelatedGuides from '@/components/marketing/RelatedGuides';
import { FEATURE_GUIDES } from '@/lib/related-guides';
import { SceneShowcase, type ShowcaseItem } from '@/components/product-scenes/SceneShowcase';

/**
 * Shared layout for the /features pages (marketing spec §4, D11, D12).
 *
 * `FeaturePageLayout` fixes one calm section order so every page reads the
 * same way:
 *
 *   1. Breadcrumb + hero — keyword H1 (no trailing period), one-sentence
 *      lead, sign-up + one secondary link, the feature's picture.
 *   2. "… nedir?" — the question as the heading and a 40–60 word answer in
 *      large type (the part answer engines quote), then the detail.
 *   3. Capabilities — a ruled list, claims checked against the product.
 *   4. How it works — steps on the pulse line with id="step-N"; the HowTo
 *      JSON-LD is built from the same array.
 *   4b. "Ekranda nasıl görünür?" — animated product scenes with sample data
 *      (src/components/product-scenes), text beside each.
 *   5. Facts — only values the product itself guarantees (§38.248).
 *   6. Industry links — real /solutions pages from RELATED_SOLUTIONS_LIST.
 *   7. "Hangi pakette?" — one sentence built from the live plans.
 *   8. FAQ — <details>; the FAQPage JSON-LD is built from the same array.
 *   9. Guides — blog posts and help articles on the subject (related-guides.ts).
 *  10. Related features and the closing panel.
 *
 * The /features hub composes the exported building blocks (shell, section
 * heading, FAQ, CTA) around its own catalog sections.
 *
 * Server components only, no request-time APIs (marketing pages stay ISR).
 * Sign-up links carry rel="nofollow" (/auth/* is noindex).
 */

export type FeatureLocale = 'tr' | 'en';

export interface FeatureCapability {
  title: string;
  body: string;
}

export interface FeatureStep {
  title: string;
  body: string;
}

export interface FeatureFact {
  /** Short value shown large, e.g. "3", "TR + EN". */
  value: string;
  /** What the value means, one line. Must be unique within the list. */
  label: string;
}

export interface FeatureSectorLink {
  /** A slug from RELATED_SOLUTIONS_LIST (unknown slugs are skipped). */
  slug: string;
  /** One short line: what this feature does in that industry. */
  use: string;
}

export interface FeatureFaq {
  q: string;
  /** Plain text: the same string goes into the FAQPage JSON-LD. */
  a: string;
}

export interface FeatureRelatedLink {
  href: string;
  title: string;
  body: string;
  photo: SiteImageName;
}

export interface FeaturePageCopy {
  /** H1 — keyword first, sentence case, no trailing period. */
  title: string;
  /** One sentence under the H1 (also the Service description). */
  lead: string;
  secondary: { href: string; label: string };
  definition: {
    title: string;
    /** The first paragraph answers the title on its own in 40–60 words: it is shown large and is the part answer engines quote. */
    paragraphs: readonly [string, ...string[]];
    note?: string;
    /** Optional link after the note, e.g. the Data Processing Agreement. */
    noteLink?: { href: string; label: string };
  };
  capabilities: { title: string; lead?: string; items: readonly FeatureCapability[] };
  steps: { title: string; lead?: string; items: readonly FeatureStep[] };
  facts: { title: string; items: readonly FeatureFact[] };
  sectors: { title: string; lead?: string; items: readonly FeatureSectorLink[] };
  faq: {
    title: string;
    items: readonly FeatureFaq[];
    /** Optional text link under the FAQ (answers stay plain text so the JSON-LD matches). */
    more?: { href: string; label: string };
  };
  related: { title: string; items: readonly FeatureRelatedLink[] };
  /** Closing CTA heading (no trailing period). */
  ctaTitle: string;
}

export interface FeatureSchemaInfo {
  /** Product name for the Service node and the breadcrumb, e.g. "Pulse AI". */
  name: string;
  serviceType: string;
  /** HowTo name — the same idea as the visible steps heading. */
  howToName: string;
}

/* ─── Shared class strings ─────────────────────────────────────────────── */

export const FEATURE_CONTAINER = 'rt-container';
export const FEATURE_SECTION_Y = 'py-[56px] lg:py-[88px]';

const SHARED = {
  tr: {
    hub: 'Özellikler',
    primary: 'Ücretsiz deneyin',
    allSectors: `${SECTOR_COUNT} sektörün hepsi`,
    ctaFacts: TRIAL_FACTS.tr,
    ctaSecondary: 'Fiyatları inceleyin',
    contactTitle: 'Aradığınız yanıt yoksa yazın:',
    scenesTitle: 'Ekranda nasıl görünür?',
    scenesLead: 'Ekranlar örnek veriyle çizildi; panelinizde kendi işletmenizin bilgileri görünür.',
    planTitle: 'Hangi pakette?',
    planCompare: 'Paketleri karşılaştırın',
  },
  en: {
    hub: 'Features',
    primary: 'Start free trial',
    allSectors: `All ${SECTOR_COUNT} industries`,
    ctaFacts: TRIAL_FACTS.en,
    ctaSecondary: 'See pricing',
    contactTitle: 'Can’t find your answer? Write to us:',
    scenesTitle: 'What does it look like on screen?',
    scenesLead: 'These screens use sample data; your panel shows your own business.',
    planTitle: 'Which plan is it in?',
    planCompare: 'Compare plans',
  },
} as const;

/* ─── Building blocks ──────────────────────────────────────────────────── */

/** Page frame: JSON-LD, navbar, <main id="main-content">, footer. */
export function FeaturePageShell({
  locale,
  jsonLd,
  children,
}: {
  locale: FeatureLocale;
  jsonLd: object;
  children: ReactNode;
}) {
  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <MarketingNavbar locale={locale} />
      <main id="main-content">{children}</main>
      <MarketingFooter locale={locale} />
    </div>
  );
}

/** H2 with an optional lead under it. */
export function FeatureSectionHeading({ id, title, lead }: { id: string; title: string; lead?: string }) {
  return (
    <div className="rt-section-head__text">
      <h2 id={id} className="rt-t-h1">
        {title}
      </h2>
      {lead ? <p className="rt-t-lead">{lead}</p> : null}
    </div>
  );
}

/**
 * FAQ — heading and support address on the left, <details> rows on the
 * right. Every answer is in the server HTML; pass the same `items` to the
 * FAQPage JSON-LD.
 */
export function FeatureFaqSection({
  locale,
  title,
  items,
  more,
  aside,
  id,
}: {
  locale: FeatureLocale;
  title: string;
  items: readonly FeatureFaq[];
  more?: { href: string; label: string };
  /** A short note under the heading (related documents). */
  aside?: ReactNode;
  /** Anchor for in-page links. */
  id?: string;
}) {
  const shared = SHARED[locale];
  return (
    <section id={id} aria-labelledby="feature-faq-title" className={FEATURE_SECTION_Y}>
      <div className="rt-container rt-faq">
        <div className="rt-faq__aside">
          <h2 id="feature-faq-title" className="rt-t-h2">
            {title}
          </h2>
          {more ? (
            <Link href={more.href} className="rt-link-arrow">
              {more.label}
            </Link>
          ) : null}
          <p className="rt-t-sm rt-t-muted">
            {shared.contactTitle}
            <br />
            <a className="rt-link" href={`mailto:${SUPPORT_EMAIL}`}>
              {SUPPORT_EMAIL}
            </a>
            <br />
            {SUPPORT_HOURS[locale]}
          </p>
          {aside}
        </div>
        <FaqList items={items} idPrefix="soru" />
      </div>
    </section>
  );
}

export interface FeaturePlanNote extends OfferQuery {
  /** The feature is in every plan (core feature). */
  everyPlan?: boolean;
  /** Extra sentence appended after the plan sentence. */
  extra?: { tr: string; en: string };
}

/** "Which plan?" note near the closing CTA. Renders nothing without plans. */
export async function FeaturePlanNoteSection({ locale, note }: { locale: FeatureLocale; note: FeaturePlanNote }) {
  let plans: Awaited<ReturnType<typeof getActivePlans>> = [];
  try {
    plans = await getActivePlans(locale);
  } catch {
    return null;
  }
  if (plans.length === 0) return null;
  const tr = locale === 'tr';
  let sentence = '';
  if (note.everyPlan) {
    // The free core (src/lib/free-tier.ts): this feature stays on without a payment too.
    sentence = tr
      ? 'Bu özellik paketlerin hepsinde ve ücretsiz kullanımda var.'
      : 'This feature is in every plan and stays on with free use.';
  } else {
    // Contact-sales plans (Franchise) have no list price; the price comes from
    // the plans you can buy by card.
    const matching = plansFor(plans, note);
    const cheapest = cheapestPlanFor(plans, note);
    if (!cheapest) return null;
    if (note.minBusinesses) {
      const extra = cheapest.extraBusiness;
      const unit = tr ? extra?.tryMonthly : extra?.usdMonthly;
      sentence = businessLimitsSentence(locale, unit ? formatMoney(unit, tr ? 'TRY' : 'USD', locale) : null);
    } else {
      const names = joinPlanNames(
        matching.map((p) => p.name),
        locale,
      );
      const price = formatPlanPrice(cheapest, locale);
      const many = matching.length > 1;
      sentence = tr
        ? `Bu özellik ${names} ${many ? 'paketlerinde' : 'paketinde'} var. ${cheapest.name} paketi bir işletme için ayda ${price}.`
        : `This feature is on the ${names} ${many ? 'plans' : 'plan'}. ${cheapest.name} costs ${price} a month for one business.`;
    }
  }
  const parts = [sentence, tr ? '14 günlük ücretsiz denemede de açıktır.' : 'It is also on during the 14-day free trial.'];
  if (note.extra) parts.push(tr ? note.extra.tr : note.extra.en);
  const shared = SHARED[locale];
  return (
    <section aria-labelledby="feature-plan-title" className={FEATURE_SECTION_Y}>
      <div className="rt-container rt-answer">
        <h2 id="feature-plan-title" className="rt-t-h2">
          {shared.planTitle}
        </h2>
        <div>
          <p className="rt-answer__short">{parts.join(' ')}</p>
          <p style={{ marginTop: 24 }}>
            <Link href={`/${locale}/pricing`} className="rt-link-arrow">
              {shared.planCompare}
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}

/** Closing panel shared by the feature, sector and tool pages. */
export function FeatureCtaSection({
  locale,
  title,
  photo,
  pricingLink = true,
}: {
  locale: FeatureLocale;
  title: string;
  photo?: SiteImageName;
  /** Off on the pricing page itself. */
  pricingLink?: boolean;
}) {
  const shared = SHARED[locale];
  return (
    <ClosingPanel id="feature-cta-title" locale={locale} title={title} facts={shared.ctaFacts} photo={photo}>
      <div className="rt-btn-group">
        <Link href={`/${locale}/auth/register`} rel="nofollow" className="rt-btn rt-btn--primary">
          {shared.primary}
        </Link>
        {pricingLink ? (
          <Link href={`/${locale}/pricing`} className="rt-btn rt-btn--ghost-white">
            {shared.ctaSecondary}
          </Link>
        ) : null}
      </div>
    </ClosingPanel>
  );
}

/* ─── Feature page ─────────────────────────────────────────────────────── */

export default function FeaturePageLayout({
  locale,
  slug,
  copy,
  schema,
  scenes,
  planNote,
}: {
  locale: FeatureLocale;
  slug: string;
  copy: FeaturePageCopy;
  schema: FeatureSchemaInfo;
  /** Animated product scenes shown after "How it works". */
  scenes?: readonly ShowcaseItem[];
  /** "Which plan?" answer above the closing panel. */
  planNote?: FeaturePlanNote;
}) {
  const shared = SHARED[locale];
  const base = `/${locale}`;
  const photo = FEATURE_IMAGE[slug];

  const jsonLd = buildFeaturePageJsonLd({
    locale,
    slug,
    name: schema.name,
    serviceType: schema.serviceType,
    description: copy.lead,
    steps: copy.steps.items,
    howToName: schema.howToName,
    faqs: copy.faq.items,
    photo,
  });

  const sectorBySlug = new Map(RELATED_SOLUTIONS_LIST.map((s) => [s.slug, s] as const));
  const seenSectors = new Set<string>();
  const sectors = copy.sectors.items.flatMap((item) => {
    const entry = sectorBySlug.get(item.slug);
    if (!entry || seenSectors.has(item.slug)) return [];
    seenSectors.add(item.slug);
    return [{ ...item, entry }];
  });
  const crumbs: Crumb[] = [{ label: shared.hub, href: `${base}/features` }, { label: schema.name }];
  const [answer, ...details] = copy.definition.paragraphs;

  return (
    <FeaturePageShell locale={locale} jsonLd={jsonLd}>
      {/* 1 · Hero */}
      <PhotoHero locale={locale} crumbs={crumbs} title={copy.title} lead={copy.lead} photo={photo} titleId="feature-title">
        <div className="rt-btn-group">
          <Link href={`${base}/auth/register`} rel="nofollow" className="rt-btn rt-btn--primary">
            {shared.primary}
          </Link>
          <Link href={copy.secondary.href} className="rt-btn rt-btn--outline">
            {copy.secondary.label}
          </Link>
        </div>
        <p className="rt-t-sm rt-t-muted">{trialFactsLine(locale)}</p>
      </PhotoHero>

      {/* 2 · Definition */}
      <section aria-labelledby="feature-definition-title" className="py-[72px] lg:py-[112px]">
        <div className="rt-container">
          <AnswerBlock id="feature-definition-title" title={copy.definition.title} answer={answer}>
            {details.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            {copy.definition.note ? (
              <p className="rt-answer__note">
                {copy.definition.note}
                {copy.definition.noteLink ? (
                  <>
                    {' '}
                    <Link href={copy.definition.noteLink.href} className="rt-link">
                      {copy.definition.noteLink.label}
                    </Link>
                  </>
                ) : null}
              </p>
            ) : null}
          </AnswerBlock>
        </div>
      </section>

      {/* 3 · Capabilities */}
      <section aria-labelledby="feature-capabilities-title" className={FEATURE_SECTION_Y}>
        <div className="rt-container">
          <FeatureSectionHeading id="feature-capabilities-title" title={copy.capabilities.title} lead={copy.capabilities.lead} />
          <ul className="rt-ruled mt-12 lg:mt-16">
            {copy.capabilities.items.map((item) => (
              <li key={item.title}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 4 · How it works */}
      <section aria-labelledby="feature-steps-title" className={FEATURE_SECTION_Y}>
        <div className="rt-container">
          <div className="rt-panel">
            <FeatureSectionHeading id="feature-steps-title" title={copy.steps.title} lead={copy.steps.lead} />
            <div className="mt-12 lg:mt-16">
              <PulseSteps items={copy.steps.items} idPrefix="step" />
            </div>
          </div>
        </div>
      </section>

      {/* 4b · Animated product scenes */}
      {scenes && scenes.length > 0 ? (
        <section aria-labelledby="feature-scenes-title" className={FEATURE_SECTION_Y}>
          <div className="rt-container">
            <FeatureSectionHeading id="feature-scenes-title" title={shared.scenesTitle} lead={shared.scenesLead} />
            <div className="mt-12 lg:mt-16">
              <SceneShowcase lang={locale} items={scenes} />
            </div>
          </div>
        </section>
      ) : null}

      {/* 5 · Facts */}
      <section aria-labelledby="feature-facts-title" className={FEATURE_SECTION_Y}>
        <div className="rt-container">
          <h2 id="feature-facts-title" className="rt-t-h2">
            {copy.facts.title}
          </h2>
          <dl className="rt-facts mt-10 lg:mt-12">
            {copy.facts.items.map((fact) => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* 6 · Industries */}
      {sectors.length > 0 ? (
        <section aria-labelledby="feature-sectors-title" className={FEATURE_SECTION_Y}>
          <div className="rt-container">
            <div className="rt-section-head">
              <FeatureSectionHeading id="feature-sectors-title" title={copy.sectors.title} lead={copy.sectors.lead} />
              <Link href={`${base}/solutions`} className="rt-btn rt-btn--outline">
                {shared.allSectors}
              </Link>
            </div>
            <LinkCards
              locale={locale}
              columns={sectors.length % 4 === 0 ? 4 : 3}
              items={sectors.map(({ slug: sectorSlug, use, entry }) => ({
                href: `${base}/solutions/${sectorSlug}`,
                title: locale === 'tr' ? entry.tr : entry.en,
                text: use,
                photo: SECTOR_IMAGE[sectorSlug],
              }))}
            />
          </div>
        </section>
      ) : null}

      {/* 7 · Which plan? */}
      {planNote ? <FeaturePlanNoteSection locale={locale} note={planNote} /> : null}

      {/* 8 · FAQ */}
      <FeatureFaqSection locale={locale} title={copy.faq.title} items={copy.faq.items} more={copy.faq.more} />

      {/* 9 · Guides */}
      <RelatedGuides locale={locale} guides={FEATURE_GUIDES[slug]} />

      {/* 10 · Related features */}
      <section aria-labelledby="feature-related-title" className={FEATURE_SECTION_Y}>
        <div className="rt-container">
          <h2 id="feature-related-title" className="rt-t-h2">
            {copy.related.title}
          </h2>
          <LinkCards
            locale={locale}
            className="mt-10 lg:mt-12"
            items={copy.related.items.map((item) => ({ href: item.href, title: item.title, text: item.body, photo: item.photo }))}
          />
        </div>
      </section>

      {/* 11 · Closing panel */}
      <div className="h-10 lg:h-16" />
      <FeatureCtaSection locale={locale} title={copy.ctaTitle} />
    </FeaturePageShell>
  );
}
