import { Fragment } from 'react';
import Link from 'next/link';
import type { Locale } from '@/lib/translations';
import { helpBodyLabels, parseInline, type BodyInput } from '@/lib/help-articles';
import FaqList from '@/components/marketing/commercial/FaqList';

/**
 * Renders a static help article from its structured body (no HTML strings).
 * Inline markup is limited to **bold** and [label](href) (see
 * src/lib/help-articles.ts); internal links use next/link, external links
 * open in a new tab.
 */

export interface HelpTocEntry {
  id: string;
  label: string;
}

function slugifyHeading(value: string) {
  return value
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

/** Section anchors + checklist + FAQ, in page order (ids are unique). */
export function helpArticleToc(body: BodyInput, locale: Locale): {
  sections: HelpTocEntry[];
  checklist: HelpTocEntry | null;
  faq: HelpTocEntry | null;
} {
  const labels = helpBodyLabels(locale);
  const used = new Set<string>();
  const unique = (base: string) => {
    let id = base || 'bolum';
    let n = 2;
    while (used.has(id)) id = `${base}-${n++}`;
    used.add(id);
    return id;
  };
  const sections = body.sections.map((section) => ({
    id: unique(slugifyHeading(section.title)),
    label: section.title,
  }));
  const checklist = body.checklist.length
    ? { id: unique(locale === 'tr' ? 'kontrol-listesi' : 'checklist'), label: labels.checklist }
    : null;
  const faq = body.faq.length ? { id: unique(locale === 'tr' ? 'sik-sorulan-sorular' : 'faq'), label: labels.faq } : null;
  return { sections, checklist, faq };
}

export function HelpInline({ text, locale }: { text: string; locale: Locale }) {
  const newTab = locale === 'tr' ? ' (yeni sekmede açılır)' : ' (opens in a new tab)';
  return (
    <>
      {parseInline(text).map((token, index) => {
        if (token.type === 'strong') {
          return (
            <strong key={index} className="font-semibold text-[var(--rt-ink-900)]">
              {token.text}
            </strong>
          );
        }
        if (token.type === 'link') {
          if (token.href.startsWith('/')) {
            return (
              <Link key={index} href={token.href} className="rt-link">
                {token.text}
              </Link>
            );
          }
          if (token.href.startsWith('mailto:')) {
            return (
              <a key={index} href={token.href} className="rt-link">
                {token.text}
              </a>
            );
          }
          return (
            <a key={index} href={token.href} target="_blank" rel="noopener noreferrer" className="rt-link">
              {token.text}
              <span className="sr-only">{newTab}</span>
            </a>
          );
        }
        return <Fragment key={index}>{token.text}</Fragment>;
      })}
    </>
  );
}

/** The article itself: short summary, sections, note, checklist and questions. */
export default function HelpArticleBody({ body, locale }: { body: BodyInput; locale: Locale }) {
  const labels = helpBodyLabels(locale);
  const toc = helpArticleToc(body, locale);

  return (
    <>
      {body.keyInsight ? (
        <p className="rt-help-short">
          <strong>{labels.summary}:</strong> <HelpInline text={body.keyInsight} locale={locale} />
        </p>
      ) : null}

      <div className="rt-prose">
        {body.sections.map((section, sectionIndex) => (
          <Fragment key={toc.sections[sectionIndex].id}>
            <h2 id={toc.sections[sectionIndex].id}>{section.title}</h2>
            {(section.paragraphs ?? []).map((paragraph, index) => (
              <p key={index}>
                <HelpInline text={paragraph} locale={locale} />
              </p>
            ))}
            {section.items?.length ? (
              section.ordered ? (
                <ol className="rt-ol">
                  {section.items.map((item, index) => (
                    <li key={index}>
                      <span>
                        <HelpInline text={item} locale={locale} />
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <ul>
                  {section.items.map((item, index) => (
                    <li key={index}>
                      <HelpInline text={item} locale={locale} />
                    </li>
                  ))}
                </ul>
              )
            ) : null}
          </Fragment>
        ))}

        {body.policyNote ? (
          <blockquote>
            <p>
              <strong>{labels.note}:</strong> <HelpInline text={body.policyNote} locale={locale} />
            </p>
          </blockquote>
        ) : null}
      </div>

      {toc.checklist ? (
        <section aria-labelledby={toc.checklist.id} className="rt-help-checklist">
          <h2 id={toc.checklist.id} className="rt-t-h3">
            {toc.checklist.label}
          </h2>
          <ul className="rt-checklist">
            {body.checklist.map((item, index) => (
              <li key={index}>
                <span>
                  <HelpInline text={item} locale={locale} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {toc.faq ? (
        <section aria-labelledby={toc.faq.id} className="mt-16">
          <h2 id={toc.faq.id} className="rt-t-h3 mb-6">
            {toc.faq.label}
          </h2>
          <FaqList
            items={body.faq.map((item) => ({ q: item.q, a: <HelpInline text={item.a} locale={locale} /> }))}
            idPrefix={locale === 'tr' ? 'soru' : 'question'}
          />
        </section>
      ) : null}
    </>
  );
}
