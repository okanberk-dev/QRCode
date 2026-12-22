import Link from 'next/link';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import PlatformLogo from '@/components/marketing/PlatformLogo';
import { REVIEW_PLATFORMS } from '@/components/marketing/commercial/review-platforms';
import { FEATURE_SECTION_Y, FeatureCtaSection, FeatureFaqSection, FeatureSectionHeading } from '@/components/marketing/FeaturePageLayout';
import { AnswerBlock, LinkCards, PhotoHero, PulseSteps } from '@/components/marketing/ritim/blocks';
import { SECTOR_IMAGE } from '@/components/marketing/ritim/media';
import { jsonLdString } from '@/lib/seo/json-ld';
import { buildSolutionSchema } from '@/lib/solution-schema';
import RelatedGuides from '@/components/marketing/RelatedGuides';
import { SECTOR_GUIDES } from '@/lib/related-guides';
import { getRelatedSolutions, SECTOR_COUNT } from '@/lib/related-solutions';
import { SECTOR_PLATFORMS, type SectorKey } from '@/lib/sector-platforms';
import { templatesForSector, type SurveyTemplateId } from '@/lib/survey-templates';
import type { SurveyQuestionType } from '@/lib/surveys';
import type { Locale } from '@/lib/translations';
import { SceneShowcase, type ShowcaseItem } from '@/components/product-scenes/SceneShowcase';

/**
 * Shared layout for sector pages under /solutions (spec D4, §4 rhythm).
 *
 * Every page passes its own copy for each section, so headings, steps,
 * placements, questions and FAQs are specific to the sector; only short
 * labels (eyebrows, buttons) are shared. Facts that already live in product
 * code are read from there instead of being retyped:
 *   - the review platforms the owner panel shows for the sector
 *     (SECTOR_PLATFORMS, the same whitelist the panel uses);
 *   - the ready survey templates for the sector (templatesForSector);
 *   - the related sector pages and their count (getRelatedSolutions,
 *     SECTOR_COUNT).
 *
 * Section order: breadcrumb + hero (the card in that kind of business) →
 * how it works → where the QR goes → what the panel does → platforms →
 * questions and templates → personal data (optional) → FAQ → guides → related pages →
 * closing panel. Blocks are the shared ones (ritim/blocks, FeaturePageLayout),
 * so every marketing page answers questions and closes the same way.
 *
 * Server component with no request-time APIs (marketing pages stay ISR).
 * Register links carry rel="nofollow" (/auth/* is noindex). JSON-LD comes
 * from buildSolutionSchema: BreadcrumbList + Service + FAQPage built from the
 * visible FAQ; no HowTo, no offer catalog, no rating markup.
 */

export interface SolutionItem {
  title: string;
  body: string;
}

export interface SolutionQuestion {
  text: string;
  type: SurveyQuestionType;
}

export interface SolutionFaq {
  q: string;
  a: string;
}

export interface SolutionPageContent {
  /** Plain sector name for the breadcrumb and the JSON-LD audience, e.g. "Diş klinikleri". */
  name: string;
  /** `<title>` (≤ 52 characters; the template adds " | Buaze") and meta description (140–160). */
  meta: { title: string; description: string };
  /** H1: keyword first, sentence case, no trailing period. Also the Service name. */
  h1: string;
  /** One or two sentences under the H1. Also the Service description. */
  lead: string;
  flow: { title: string; lead?: string; steps: readonly SolutionItem[] };
  placements: { title: string; lead?: string; items: readonly SolutionItem[]; tip?: string };
  uses: { title: string; lead?: string; items: readonly SolutionItem[] };
  platforms: { title: string; lead: string; note?: string };
  questions: {
    title: string;
    lead: string;
    /** Example survey questions for this sector. */
    items: readonly SolutionQuestion[];
    /** Ready Audit Center templates that fit the sector (titles as in the product). */
    audits: readonly SolutionItem[];
  };
  /** Sector note on personal, health or children's data. */
  privacy?: { title: string; paragraphs: readonly string[] };
  faq: { title: string; items: readonly SolutionFaq[] };
  /** Closing CTA heading (no trailing period). */
  ctaTitle: string;
}

export interface SolutionPageLayoutProps {
  locale: Locale;
  /** Route slug under /solutions, e.g. "dentists". */
  slug: string;
  /** Product sector of a business of this kind (drives platforms and survey templates). */
  sector: SectorKey;
  content: SolutionPageContent;
  /** Animated product scene under "How it works" (sample business of this sector). */
  scene?: ShowcaseItem;
}

/** Marketing-voice summaries of the survey templates (titles come from survey-templates.ts). */
const SURVEY_TEMPLATE_BLURB: Record<SurveyTemplateId, { tr: string; en: string }> = {
  'satisfaction-plus': {
    tr: 'Genel puan, en çok önem verilen konu ve serbest yorum.',
    en: 'Overall rating, what mattered most and a free comment.',
  },
  'nps-one': {
    tr: 'Sizi tavsiye etme isteğini 0–10 arası tek soruyla ölçer.',
    en: 'One 0–10 question on how likely people are to recommend you.',
  },
  'quick-stars': {
    tr: 'Tek bir yıldız sorusundan oluşan en kısa anket.',
    en: 'The shortest survey: a single star question.',
  },
  'table-service': {
    tr: 'Yemek, servis, bekleme süresi ve serbest not.',
    en: 'Food, service, waiting time and a free note.',
  },
  'post-stay': {
    tr: 'Oda temizliği, personelin ilgisi ve tavsiye isteği.',
    en: 'Room cleanliness, staff care and willingness to recommend.',
  },
  'post-visit': {
    tr: 'Randevu ve ekip deneyimi; sağlık bilgisi sormaz.',
    en: 'Appointment and team experience; asks for no health details.',
  },
  'post-service': {
    tr: 'Hizmet kalitesi, uzmanın ilgisi ve yeniden tercih.',
    en: 'Service quality, specialist care and whether they would return.',
  },
  'in-store': {
    tr: 'Mağaza deneyimi, ürün bulma kolaylığı ve personelin ilgisi.',
    en: 'Store experience, finding products and staff care.',
  },
};

const SHARED = {
  tr: {
    solutions: 'Çözümler',
    facts: '14 gün ücretsiz · Kredi kartı gerekmez · Otomatik çekim yok',
    primary: 'Ücretsiz deneyin',
    secondary: 'Nasıl çalıştığını görün',
    platformsListLabel: 'Bu sektörde panelin gösterdiği yorum platformları',
    platformsFootnote:
      'Buaze bu platformlardaki yorumları gelen kutunuza aktarmaz; müşteriyi seçtiğiniz platformun yorum sayfasına gönderir. Bağlantılarınız her gün otomatik olarak kontrol edilir.',
    platformsLink: 'Platform bağlantılarını inceleyin',
    questionsHeading: 'Örnek anket soruları',
    questionsHint: 'Soruları Anketler bölümünde kendiniz yazarsınız; anket başına en fazla 30 soru eklenebilir.',
    surveyTemplatesHeading: 'Hazır anket şablonları',
    auditTemplatesHeading: 'Hazır denetim şablonları',
    auditTemplatesLead: 'Denetim Merkezi ekibinizin iç kontrolleri içindir; bu formlar müşteriye gösterilmez.',
    auditsNote: '',
    surveysLink: 'Anketleri inceleyin',
    auditsLink: 'Denetim Merkezi’ni inceleyin',
    questionTypes: {
      rating: 'Yıldız 1–5',
      nps: 'Tavsiye 0–10',
      short_text: 'Kısa metin',
      long_text: 'Uzun metin',
      multiple_choice: 'Çoktan seçmeli',
    } satisfies Record<SurveyQuestionType, string>,
    privacyLinks: [
      { label: 'KVKK aydınlatma metni', path: '/kvkk' },
      { label: 'Veri İşleyici Sözleşmesi', path: '/veri-isleyici-sozlesmesi' },
    ],
    faqMore: 'Tüm soruları görün',
    relatedTitle: 'Benzer işletmeler',
    allSectors: `${SECTOR_COUNT} sektörün hepsi`,
    resourcesTitle: 'Kaynaklar',
    resources: [
      { label: 'Nasıl çalışır', path: '/how-it-works' },
      { label: 'Fiyatlandırma', path: '/pricing' },
      { label: 'Google yorum kuralları', path: '/google-compliance' },
      { label: 'Ücretsiz QR kod oluşturucu', path: '/solutions/qr-generator' },
    ],
  },
  en: {
    solutions: 'Solutions',
    facts: '14 days free · No credit card · No automatic charge',
    primary: 'Start free trial',
    secondary: 'See how it works',
    platformsListLabel: 'Review platforms the panel shows for this industry',
    platformsFootnote:
      'Buaze doesn’t bring reviews from these platforms into your inbox; it sends the customer to your chosen platform’s review page. Your links are checked automatically every day.',
    platformsLink: 'See platform links',
    questionsHeading: 'Sample survey questions',
    questionsHint: 'You write the questions yourself in Surveys; a survey can have up to 30 questions.',
    surveyTemplatesHeading: 'Ready-made survey templates',
    auditTemplatesHeading: 'Ready-made audit templates',
    auditTemplatesLead: "The Audit Center is for your team’s internal checks; these forms are not shown to customers.",
    auditsNote:
      'The ready-made audit templates are currently written in Turkish; you can also build your own checklist in English.',
    surveysLink: 'See Surveys',
    auditsLink: 'See the Audit Center',
    questionTypes: {
      rating: 'Stars 1–5',
      nps: 'Recommend 0–10',
      short_text: 'Short text',
      long_text: 'Long text',
      multiple_choice: 'Multiple choice',
    } satisfies Record<SurveyQuestionType, string>,
    privacyLinks: [
      { label: 'KVKK notice', path: '/kvkk' },
      { label: 'Data processing agreement', path: '/veri-isleyici-sozlesmesi' },
    ],
    faqMore: 'See all questions',
    relatedTitle: 'Similar businesses',
    allSectors: `All ${SECTOR_COUNT} industries`,
    resourcesTitle: 'Resources',
    resources: [
      { label: 'How it works', path: '/how-it-works' },
      { label: 'Pricing', path: '/pricing' },
      { label: 'Google review guidelines', path: '/google-compliance' },
      { label: 'Free QR code generator', path: '/solutions/qr-generator' },
    ],
  },
} as const;

/** SECTOR_PLATFORMS ids → the logo and name used across the site. */
const PLATFORM = new Map(REVIEW_PLATFORMS.map((p) => [p.key, p] as const));

export default function SolutionPageLayout({ locale, slug, sector, content, scene }: SolutionPageLayoutProps) {
  const shared = SHARED[locale];
  const base = `/${locale}`;
  const flowId = 'how-it-works';

  const jsonLd = buildSolutionSchema({
    locale,
    slug,
    industryLabel: content.name,
    serviceName: content.h1,
    description: content.lead,
    faqs: content.faq.items,
    photo: SECTOR_IMAGE[slug],
  });

  const platforms = SECTOR_PLATFORMS[sector].flatMap((id) => PLATFORM.get(id === 'trendyol' ? 'trendyol_go' : id) ?? []);
  const surveyTemplates = templatesForSector(sector).map((template) => ({
    id: template.id,
    title: template.title[locale],
    body: SURVEY_TEMPLATE_BLURB[template.id]?.[locale] ?? template.description[locale],
  }));
  const related = getRelatedSolutions(slug, 3);

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <MarketingNavbar locale={locale} />

      <main id="main-content">
        {/* 1 · Hero */}
        <PhotoHero
          locale={locale}
          crumbs={[{ label: shared.solutions, href: `${base}/solutions` }, { label: content.name }]}
          title={content.h1}
          lead={content.lead}
          photo={SECTOR_IMAGE[slug]}
          titleId="solution-title"
        >
          <div className="rt-btn-group">
            <Link href={`${base}/auth/register`} rel="nofollow" className="rt-btn rt-btn--primary">
              {shared.primary}
            </Link>
            <a href={`#${flowId}`} className="rt-btn rt-btn--outline">
              {shared.secondary}
            </a>
          </div>
          <p className="rt-t-sm rt-t-muted">{shared.facts}</p>
        </PhotoHero>

        {/* 2 · How it works */}
        <section id={flowId} aria-labelledby="solution-flow-title" className="py-[72px] lg:py-[112px]">
          <div className="rt-container">
            <div className="rt-panel">
              <FeatureSectionHeading id="solution-flow-title" title={content.flow.title} lead={content.flow.lead} />
              <div className="mt-12 lg:mt-16">
                <PulseSteps items={content.flow.steps} />
              </div>
            </div>
            {scene ? (
              <div className="mt-16 lg:mt-24">
                <SceneShowcase lang={locale} items={[scene]} />
              </div>
            ) : null}
          </div>
        </section>

        {/* 3 · Where the QR goes */}
        <section aria-labelledby="solution-placement-title" className={FEATURE_SECTION_Y}>
          <div className="rt-container">
            <FeatureSectionHeading id="solution-placement-title" title={content.placements.title} lead={content.placements.lead} />
            <ul className="rt-ruled rt-ruled--2 mt-12 lg:mt-16">
              {content.placements.items.map((item) => (
                <li key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </li>
              ))}
            </ul>
            {content.placements.tip ? (
              <p className="rt-answer__note max-w-[820px] text-[17px] leading-[28px]">{content.placements.tip}</p>
            ) : null}
          </div>
        </section>

        {/* 4 · What the panel does for this sector */}
        <section aria-labelledby="solution-uses-title" className={FEATURE_SECTION_Y}>
          <div className="rt-container">
            <FeatureSectionHeading id="solution-uses-title" title={content.uses.title} lead={content.uses.lead} />
            <ul className="rt-ruled mt-12 lg:mt-16">
              {content.uses.items.map((item) => (
                <li key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 5 · Review platforms for the sector */}
        <section aria-labelledby="solution-platforms-title" className={FEATURE_SECTION_Y}>
          <div className="rt-container rt-answer">
            <div className="rt-faq__aside">
              <h2 id="solution-platforms-title" className="rt-t-h2">
                {content.platforms.title}
              </h2>
              <Link href={`${base}/integrations`} className="rt-link-arrow">
                {shared.platformsLink}
              </Link>
            </div>
            <div>
              <p className="rt-answer__short">{content.platforms.lead}</p>
              <ul aria-label={shared.platformsListLabel} className="rt-logo-list mt-8">
                {platforms.map((platform) => (
                  <li key={platform.key}>
                    <PlatformLogo id={platform.logo} size={28} rounded={8} />
                    {platform.name}
                  </li>
                ))}
              </ul>
              <div className="rt-answer__more">
                {content.platforms.note ? <p>{content.platforms.note}</p> : null}
                <p>{shared.platformsFootnote}</p>
              </div>
            </div>
          </div>
        </section>

        {/* 6 · What to ask: sample survey questions and ready templates */}
        <section aria-labelledby="solution-questions-title" className={FEATURE_SECTION_Y}>
          <div className="rt-container">
            <FeatureSectionHeading id="solution-questions-title" title={content.questions.title} lead={content.questions.lead} />
            <div className="rt-duo rt-duo--even mt-12 !items-start lg:mt-16">
              <div>
                <h3 className="rt-t-h3">{shared.questionsHeading}</h3>
                <ol className="rt-qlist mt-6">
                  {content.questions.items.map((question) => (
                    <li key={question.text}>
                      <span>{question.text}</span>
                      <span>{shared.questionTypes[question.type]}</span>
                    </li>
                  ))}
                </ol>
                <p className="rt-note mt-5">{shared.questionsHint}</p>
              </div>

              <div className="grid gap-12">
                <div>
                  <h3 className="rt-t-h3">{shared.surveyTemplatesHeading}</h3>
                  <dl className="rt-rows mt-6">
                    {surveyTemplates.map((template) => (
                      <div key={template.id}>
                        <dt>{template.title}</dt>
                        <dd>{template.body}</dd>
                      </div>
                    ))}
                  </dl>
                  <Link href={`${base}/features/surveys`} className="rt-link-arrow mt-3">
                    {shared.surveysLink}
                  </Link>
                </div>

                {content.questions.audits.length > 0 ? (
                  <div>
                    <h3 className="rt-t-h3">{shared.auditTemplatesHeading}</h3>
                    <p className="rt-t-muted mt-3">{shared.auditTemplatesLead}</p>
                    <dl className="rt-rows mt-6">
                      {content.questions.audits.map((audit) => (
                        <div key={audit.title}>
                          <dt>{audit.title}</dt>
                          <dd>{audit.body}</dd>
                        </div>
                      ))}
                    </dl>
                    {shared.auditsNote ? <p className="rt-note mt-2">{shared.auditsNote}</p> : null}
                    <Link href={`${base}/features/audit-center`} className="rt-link-arrow mt-3">
                      {shared.auditsLink}
                    </Link>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </section>

        {/* 7 · Personal data note (sectors with health or other sensitive data) */}
        {content.privacy ? (
          <section aria-labelledby="solution-privacy-title" className={FEATURE_SECTION_Y}>
            <div className="rt-container">
              <AnswerBlock id="solution-privacy-title" title={content.privacy.title} answer={content.privacy.paragraphs[0]}>
                {content.privacy.paragraphs.slice(1).map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                <p className="flex flex-wrap gap-x-8 gap-y-3">
                  {shared.privacyLinks.map((link) => (
                    <Link key={link.path} href={`${base}${link.path}`} className="rt-link-arrow">
                      {link.label}
                    </Link>
                  ))}
                </p>
              </AnswerBlock>
            </div>
          </section>
        ) : null}

        {/* 8 · FAQ — the FAQPage JSON-LD is built from the same array */}
        <FeatureFaqSection
          locale={locale}
          title={content.faq.title}
          items={content.faq.items}
          more={{ href: `${base}/faq`, label: shared.faqMore }}
        />

        {/* 9 · Guides */}
        <RelatedGuides locale={locale} guides={SECTOR_GUIDES[slug]} />

        {/* 10 · Related sectors and resources */}
        <section aria-labelledby="solution-related-title" className={FEATURE_SECTION_Y}>
          <div className="rt-container">
            <div className="rt-section-head">
              <h2 id="solution-related-title" className="rt-t-h2">
                {shared.relatedTitle}
              </h2>
              <Link href={`${base}/solutions`} className="rt-btn rt-btn--outline">
                {shared.allSectors}
              </Link>
            </div>
            <LinkCards
              locale={locale}
              items={related.map((entry) => ({
                href: `${base}/solutions/${entry.slug}`,
                title: locale === 'tr' ? entry.tr : entry.en,
                photo: SECTOR_IMAGE[entry.slug],
              }))}
            />
            <nav aria-label={shared.resourcesTitle} className="mt-12 flex flex-wrap gap-x-10 gap-y-4 border-t border-[var(--rt-line)] pt-6">
              {shared.resources.map((resource) => (
                <Link key={resource.path} href={`${base}${resource.path}`} className="rt-link-arrow">
                  {resource.label}
                </Link>
              ))}
            </nav>
          </div>
        </section>

        {/* 11 · Closing panel */}
        <div className="h-10 lg:h-16" />
        <FeatureCtaSection locale={locale} title={content.ctaTitle} />
      </main>

      <MarketingFooter locale={locale} />
    </div>
  );
}
