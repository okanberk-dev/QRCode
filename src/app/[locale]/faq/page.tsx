import type { Metadata } from 'next';
import Link from 'next/link';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import FaqList from '@/components/marketing/commercial/FaqList';
import { PageHead } from '@/components/marketing/ritim/blocks';
import { jsonLdString } from '@/lib/seo/json-ld';
import { buildPageGraph, buildPageMetadata } from '@/lib/seo/page';
import { SUPPORT_EMAIL, SUPPORT_HOURS } from '@/lib/company-constants';
import type { Locale } from '@/lib/translations';
import { buildFaqGroups } from './_content';

/**
 * /faq — grouped questions about the product as it works today. Every answer
 * is checked against the code (review flow with the owner's 4★/5★ threshold,
 * link-only platforms, TL card payments + 14-day trial, team roles, KVKK). The
 * FAQPage JSON-LD is built from the same arrays as the visible questions.
 * Static: no headers()/cookies()/searchParams (CLAUDE.md §35.12.3).
 */

export const revalidate = 3600;

type Lang = 'tr' | 'en';

const META = {
  tr: {
    title: 'Sık sorulan sorular: kurulum, yorum akışı ve fiyat',
    description:
      'Buaze hakkında sık sorulan sorular: QR yorum akışı, kurulum, platform bağlantıları, fiyat ve 14 günlük ücretsiz deneme, ekip rolleri, KVKK ve destek.',
  },
  en: {
    title: 'FAQ: setup, the review flow, pricing and data',
    description:
      'Common questions about Buaze: the QR review flow, setup, platform links, pricing and the 14-day free trial, team roles, data protection and support.',
  },
} as const;

const PAGE_COPY = {
  tr: {
    crumb: 'Sık sorulan sorular',
    h1: 'Buaze hakkında sık sorulan sorular',
    lead: 'Yorum akışı, kurulum, fiyatlar, ekip ve veriler hakkında en sık sorulan soruların yanıtları.',
    topicsLabel: 'Konular',
    ctaTitle: 'Yanıtını bulamadığınız bir soru mu var?',
    ctaBody: `${SUPPORT_EMAIL} adresine yazın ya da iletişim formunu kullanın. ${SUPPORT_HOURS.tr}`,
    ctaPrimary: 'İletişime geçin',
    ctaSecondary: 'Yardım merkezi',
  },
  en: {
    crumb: 'FAQ',
    h1: 'Frequently asked questions about Buaze',
    lead: 'Answers to the most common questions about the review flow, setup, pricing, teams and data.',
    topicsLabel: 'Topics',
    ctaTitle: "Didn't find your answer?",
    ctaBody: `Write to ${SUPPORT_EMAIL} or use the contact form. ${SUPPORT_HOURS.en}`,
    ctaPrimary: 'Contact us',
    ctaSecondary: 'Help center',
  },
} as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const lang: Lang = (await params).locale === 'en' ? 'en' : 'tr';
  return buildPageMetadata({ locale: lang, path: '/faq', ...META[lang] });
}

export default async function FaqPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const lang: Lang = (await params).locale === 'en' ? 'en' : 'tr';
  const copy = PAGE_COPY[lang];
  const groups = buildFaqGroups(lang);

  const jsonLd = buildPageGraph({
    locale: lang,
    path: '/faq',
    name: copy.h1,
    description: META[lang].description,
    crumbs: [{ name: copy.crumb }],
    faqs: groups.flatMap((group) => group.items),
  });

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <MarketingNavbar locale={lang} />
      <main id="main-content">
        <PageHead locale={lang} crumbs={[{ label: copy.crumb }]} title={copy.h1} lead={copy.lead} titleId="faq-title">
          <nav aria-label={copy.topicsLabel}>
            <ul className="flex flex-wrap gap-x-8 gap-y-3">
              {groups.map((group) => (
                <li key={group.id}>
                  <a href={`#${group.id}`} className="rt-link-arrow">
                    {group.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </PageHead>

        <div className="rt-container grid gap-[72px] pb-[72px] lg:gap-[104px] lg:pb-[104px]">
          {groups.map((group) => (
            <section key={group.id} id={group.id} aria-labelledby={`${group.id}-title`} className="rt-faq">
              <h2 id={`${group.id}-title`} className="rt-t-h2">
                {group.title}
              </h2>
              <FaqList
                idPrefix={group.id}
                items={group.items.map((item) => ({
                  q: item.q,
                  a: (
                    <>
                      {item.a}
                      {item.links?.map((link) => (
                        <span key={link.href} className="mt-3 block">
                          <Link href={link.href} className="rt-link-arrow">
                            {link.label}
                          </Link>
                        </span>
                      ))}
                    </>
                  ),
                }))}
              />
            </section>
          ))}
        </div>

        <section aria-labelledby="faq-cta-title" className="pb-[72px] lg:pb-[112px]">
          <div className="rt-container">
            <div className="rt-cta-panel">
              <h2 id="faq-cta-title" className="rt-t-h1">
                {copy.ctaTitle}
              </h2>
              <div className="rt-cta-panel__right">
                <p style={{ color: 'rgba(255,255,255,.82)' }}>{copy.ctaBody}</p>
                <div className="rt-btn-group">
                  <Link href={`/${lang}/contact`} className="rt-btn rt-btn--primary">
                    {copy.ctaPrimary}
                  </Link>
                  <Link href={`/${lang}/help`} className="rt-btn rt-btn--ghost-white">
                    {copy.ctaSecondary}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
      <MarketingFooter locale={lang} />
    </div>
  );
}
