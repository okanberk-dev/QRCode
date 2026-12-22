import type { Metadata } from 'next';
import Link from 'next/link';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import { PageHead } from '@/components/marketing/ritim/blocks';
import { GLOSSARY, GLOSSARY_TERM_COUNT, glossaryLinkPath } from '@/lib/glossary';
import { jsonLdString } from '@/lib/seo/json-ld';
import { buildPageGraph, buildPageMetadata, pageUrl } from '@/lib/seo/page';
import type { Locale } from '@/lib/translations';

/**
 * /glossary — short, self-contained definitions of the terms the rest of the
 * site uses. Every term has its own anchor, so an article, an answer engine
 * or a customer can link to exactly one definition. Content and the
 * DefinedTermSet come from src/lib/glossary.ts. Static page (§35.12.3).
 */

export const revalidate = 86400;

type Lang = 'tr' | 'en';

const PATH = '/glossary';

const COPY = {
  tr: {
    title: 'Yorum yönetimi sözlüğü: QR, Google ve itibar',
    description: `Yorum filtreleme, Place ID, yönlendirme eşiği, tavsiye skoru ve KVKK dahil ${GLOSSARY_TERM_COUNT} terimin kısa ve sade tanımı. Örneklerle, reklamsız.`,
    crumb: 'Sözlük',
    h1: 'Yorum yönetimi sözlüğü',
    lead: 'QR kodla geri bildirim, Google yorumları ve müşteri memnuniyeti üzerine konuşurken geçen terimler, birkaç cümlelik tanımlarla.',
    groups: 'Konular',
    more: 'Aradığınız terim yoksa',
    moreBody: 'Yardım merkezinde adım adım rehberler, blogda daha uzun yazılar var.',
    help: 'Yardım merkezi',
    blog: 'Blog',
  },
  en: {
    title: 'Review management glossary: QR, Google, metrics',
    description: `Short, plain definitions of ${GLOSSARY_TERM_COUNT} terms, including review gating, Place ID, rating threshold, Net Promoter Score and marketing consent.`,
    crumb: 'Glossary',
    h1: 'Review management glossary',
    lead: 'The terms that come up around QR feedback, Google reviews and customer satisfaction, each defined in a few sentences.',
    groups: 'Topics',
    more: 'Looking for something else?',
    moreBody: 'The help center has step-by-step guides and the blog has longer articles.',
    help: 'Help center',
    blog: 'Blog',
  },
} as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const lang: Lang = (await params).locale === 'en' ? 'en' : 'tr';
  return buildPageMetadata({ locale: lang, path: PATH, title: COPY[lang].title, description: COPY[lang].description });
}

export default async function GlossaryPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const lang: Lang = (await params).locale === 'en' ? 'en' : 'tr';
  const copy = COPY[lang];
  const url = pageUrl(lang, PATH);
  const setId = `${url}#terms`;

  const jsonLd = buildPageGraph({
    locale: lang,
    path: PATH,
    name: copy.h1,
    description: copy.description,
    crumbs: [{ name: copy.crumb }],
    mainEntityId: setId,
    nodes: [
      {
        '@type': 'DefinedTermSet',
        '@id': setId,
        name: copy.h1,
        url,
        inLanguage: lang === 'tr' ? 'tr-TR' : 'en-US',
        hasDefinedTerm: GLOSSARY.flatMap((group) =>
          group.terms.map((term) => ({
            '@type': 'DefinedTerm',
            '@id': `${url}#${term.id}`,
            url: `${url}#${term.id}`,
            name: term[lang].term,
            description: term[lang].definition,
            inDefinedTermSet: { '@id': setId },
          })),
        ),
      },
    ],
  });

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <MarketingNavbar locale={lang} />
      <main id="main-content">
        <PageHead locale={lang} crumbs={[{ label: copy.crumb }]} title={copy.h1} lead={copy.lead} titleId="glossary-title">
          <nav aria-label={copy.groups}>
            <ul className="flex flex-wrap gap-x-8 gap-y-3">
              {GLOSSARY.map((group) => (
                <li key={group.id}>
                  <a href={`#topic-${group.id}`} className="rt-link-arrow">
                    {group[lang]}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </PageHead>

        <div className="rt-container grid gap-[72px] pb-[72px] lg:gap-[104px] lg:pb-[104px]">
          {GLOSSARY.map((group) => (
            <section key={group.id} id={`topic-${group.id}`} aria-labelledby={`topic-${group.id}-title`} className="rt-faq">
              <h2 id={`topic-${group.id}-title`} className="rt-t-h2">
                {group[lang]}
              </h2>
              <dl className="rt-terms">
                {group.terms.map((term) => (
                  <div key={term.id} id={term.id}>
                    <dt>
                      <dfn>{term[lang].term}</dfn>
                    </dt>
                    <dd>
                      <p>{term[lang].definition}</p>
                      {term.link ? (
                        <Link href={`/${lang}${glossaryLinkPath(term.link, lang)}`} className="rt-link-arrow">
                          {term.link[lang]}
                        </Link>
                      ) : null}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>

        <section aria-labelledby="glossary-more-title" className="pb-[72px] lg:pb-[112px]">
          <div className="rt-container">
            <div className="rt-cta-panel">
              <h2 id="glossary-more-title" className="rt-t-h1">
                {copy.more}
              </h2>
              <div className="rt-cta-panel__right">
                <p style={{ color: 'rgba(255,255,255,.82)' }}>{copy.moreBody}</p>
                <div className="rt-btn-group">
                  <Link href={`/${lang}/help`} className="rt-btn rt-btn--primary">
                    {copy.help}
                  </Link>
                  <Link href={`/${lang}/blog`} className="rt-btn rt-btn--ghost-white">
                    {copy.blog}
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
