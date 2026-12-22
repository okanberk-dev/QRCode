import Link from 'next/link';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import { Breadcrumbs } from '@/components/marketing/ritim/blocks';
import { LEGAL_DOCUMENT_LABELS, type LegalDocumentKey } from '@/lib/legal/keys';
import type { LegalDocumentSnapshot } from '@/lib/legal/loader';
import { LEGAL_PAGE_GROUPS, LEGAL_PUBLIC_PAGES, legalPagePath } from '@/lib/legal/public-pages';
import { renderLegalContentWithToc } from '@/lib/legal/render';
import { jsonLdString } from '@/lib/seo/json-ld';
import { buildPageGraph, type PageLocale } from '@/lib/seo/page';
import { SUPPORT_EMAIL } from '@/lib/company-constants';
import { resolveDisplayTimeZone } from '@/lib/timezone';

/**
 * Every public legal document (routes via `legal-route.tsx`). The text comes
 * from the admin panel; this draws the page around it: contents list on the
 * left, the document, then the other legal texts by subject. Everything but
 * the document is left out of print.
 */
export default function LegalDocumentPage({
  locale,
  documentKey,
  doc,
  metaDescription,
}: {
  locale: PageLocale;
  documentKey: LegalDocumentKey;
  doc: LegalDocumentSnapshot;
  metaDescription: string;
}) {
  const isTr = locale === 'tr';
  const path = legalPagePath(documentKey, locale);
  const { blocks, headings } = renderLegalContentWithToc(doc.content, locale);
  const contents = headings.filter((heading) => heading.level === 2);
  const effective = doc.effectiveAt ?? doc.updatedAt;
  const effectiveLabel = effective
    ? new Date(effective).toLocaleDateString(isTr ? 'tr-TR' : 'en-GB', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: resolveDisplayTimeZone(),
      })
    : null;

  const copy = isTr
    ? {
        effective: 'Yürürlük tarihi',
        version: 'Sürüm',
        contents: 'Bu metinde',
        question: 'Bu metinle ilgili sorularınız için',
        others: 'Diğer hukuki metinler',
      }
    : {
        effective: 'In effect since',
        version: 'Version',
        contents: 'In this document',
        question: 'Questions about this document:',
        others: 'Other legal documents',
      };

  const jsonLd = buildPageGraph({
    locale,
    path,
    name: doc.title,
    description: metaDescription,
    crumbs: [{ name: doc.title }],
    extra: {
      ...(doc.updatedAt ? { dateModified: new Date(doc.updatedAt).toISOString() } : {}),
      ...(doc.effectiveAt ? { datePublished: new Date(doc.effectiveAt).toISOString() } : {}),
      ...(doc.version > 0 ? { version: doc.version } : {}),
    },
  });

  const toc = (
    <ol>
      {contents.map((heading) => (
        <li key={heading.id}>
          <a href={`#${heading.id}`}>{heading.text}</a>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="min-h-screen bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <div className="legal-print-hide">
        <MarketingNavbar locale={locale} />
      </div>

      <main id="main-content">
        <article aria-labelledby="legal-title" className="rt-container">
          <div className="legal-print-hide">
            <Breadcrumbs locale={locale} items={[{ label: doc.title }]} />
          </div>
          <header className="rt-post-head rt-post-head--guide">
            <h1 id="legal-title" className="rt-t-h1">
              {doc.title}
            </h1>
            {doc.description ? <p className="rt-legal-summary">{doc.description}</p> : null}
            {effectiveLabel ? (
              <p className="rt-byline">
                <span>
                  {copy.effective}: <time dateTime={new Date(effective!).toISOString()}>{effectiveLabel}</time>
                </span>
                {doc.version > 0 ? (
                  <span>
                    {copy.version} {doc.version}
                  </span>
                ) : null}
              </p>
            ) : null}
          </header>

          <div className="rt-article rt-article--guide">
            <aside className="rt-article__aside legal-print-hide">
              {contents.length > 1 ? (
                <nav aria-label={copy.contents} className="rt-toc rt-toc--long">
                  <p>{copy.contents}</p>
                  {toc}
                </nav>
              ) : null}
            </aside>
            <div className="rt-article__body">
              {contents.length > 1 ? (
                <details className="rt-toc rt-toc--mobile legal-print-hide">
                  <summary>{copy.contents}</summary>
                  {toc}
                </details>
              ) : null}
              <div className="rt-prose rt-legal">{blocks}</div>
              <p className="rt-legal-contact">
                {copy.question} <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
              </p>
            </div>
          </div>
        </article>

        <section aria-labelledby="legal-others" className="rt-section rt-section--alt legal-print-hide">
          <div className="rt-container">
            <h2 id="legal-others" className="rt-t-h3">
              {copy.others}
            </h2>
            <div className="rt-ruled rt-help-index rt-legal-index">
              {LEGAL_PAGE_GROUPS.map((group) => (
                <div key={group.id}>
                  <h3>{group.title[locale]}</h3>
                  <ul>
                    {LEGAL_PUBLIC_PAGES.filter((page) => page.group === group.id && page.key !== documentKey).map((page) => (
                      <li key={page.key}>
                        <Link href={`/${locale}/${page.slug[locale]}`} prefetch={false}>
                          {LEGAL_DOCUMENT_LABELS[page.key][locale]}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <div className="legal-print-hide">
        <MarketingFooter locale={locale} />
      </div>
    </div>
  );
}
