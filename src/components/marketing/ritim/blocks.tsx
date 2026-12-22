import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { siteImage, type SiteImageName } from './media';

/**
 * Shared server blocks of the marketing design (CLAUDE.md §62,
 * docs/design/MARKETING_DESIGN.md). Every page is composed from these: a
 * photo from the rendered set, a short answer, a ruled list, steps joined by
 * the pulse line, and one closing panel.
 */
type Lang = 'tr' | 'en';

/** A picture from the registry. Fills its box; the box sets the ratio. */
export function SitePhoto({
  name,
  locale,
  sizes,
  priority = false,
  decorative = false,
}: {
  name: SiteImageName;
  locale: Lang;
  sizes: string;
  priority?: boolean;
  /** True where the text next to it already says the same (link cards). */
  decorative?: boolean;
}) {
  const image = siteImage(name, locale);
  return <Image src={image.src} alt={decorative ? '' : image.alt} fill priority={priority} sizes={sizes} />;
}

export interface Crumb {
  label: string;
  /** Left out for the current page. */
  href?: string;
}

/** Visible breadcrumb; pages pass the same trail to their BreadcrumbList. */
export function Breadcrumbs({ locale, items }: { locale: Lang; items: readonly Crumb[] }) {
  return (
    <nav aria-label={locale === 'tr' ? 'Sayfa konumu' : 'Breadcrumb'} className="rt-crumbs">
      <ol>
        <li>
          <Link href={`/${locale}`}>{locale === 'tr' ? 'Ana sayfa' : 'Home'}</Link>
        </li>
        {items.map((item) => (
          <li key={item.label}>{item.href ? <Link href={item.href}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}</li>
        ))}
      </ol>
    </nav>
  );
}

/** Page opening: copy in the text column, the photo bleeds to the right edge. */
export function PhotoHero({
  locale,
  crumbs,
  title,
  lead,
  children,
  photo,
  titleId = 'page-title',
}: {
  locale: Lang;
  crumbs?: readonly Crumb[];
  title: string;
  lead: ReactNode;
  /** Buttons and the small line under them. */
  children?: ReactNode;
  photo: SiteImageName;
  titleId?: string;
}) {
  return (
    <section aria-labelledby={titleId}>
      {crumbs ? (
        <div className="rt-container">
          <Breadcrumbs locale={locale} items={crumbs} />
        </div>
      ) : null}
      <div className="rt-bleed">
        <div className="rt-bleed__text">
          <h1 id={titleId} className="rt-t-h1">
            {title}
          </h1>
          <p className="rt-t-lead">{lead}</p>
          {children}
        </div>
        <figure className="rt-bleed__media">
          <SitePhoto name={photo} locale={locale} priority sizes="(max-width: 1023px) 100vw, 56vw" />
        </figure>
      </div>
    </section>
  );
}

/** Page opening without a picture: tools, price list, contact, long texts. */
export function PageHead({
  locale,
  crumbs,
  title,
  lead,
  facts,
  children,
  titleId = 'page-title',
}: {
  locale: Lang;
  crumbs?: readonly Crumb[];
  title: string;
  lead?: ReactNode;
  /** Short facts with a tick, one line. */
  facts?: readonly string[];
  children?: ReactNode;
  titleId?: string;
}) {
  return (
    <section aria-labelledby={titleId} className="rt-container">
      {crumbs ? <Breadcrumbs locale={locale} items={crumbs} /> : null}
      <div className="rt-page-head">
        <div className="rt-page-head__text">
          <h1 id={titleId} className="rt-t-h1 rt-page-head__title">
            {title}
          </h1>
          {lead ? <p className="rt-t-lead">{lead}</p> : null}
          {facts ? (
            <ul className="rt-page-head__meta">
              {facts.map((fact) => (
                <li key={fact}>
                  <span>{fact}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {children}
        </div>
      </div>
    </section>
  );
}

export interface LinkCard {
  href: string;
  title: string;
  text?: ReactNode;
  photo: SiteImageName;
}

/** Picture cards that link to other pages. The whole card is one link. */
export function LinkCards({
  locale,
  items,
  columns = 3,
  stack = false,
  className = '',
}: {
  locale: Lang;
  items: readonly LinkCard[];
  columns?: 2 | 3 | 4;
  /** Stack on phones instead of the sideways row (long texts). */
  stack?: boolean;
  className?: string;
}) {
  const variant = columns === 4 ? '' : ` rt-cards--${columns}`;
  return (
    <ul className={`rt-cards${variant}${stack ? ' rt-cards--stack' : ''}${className ? ` ${className}` : ''}`}>
      {items.map((item) => (
        <li key={item.href}>
          <Link href={item.href} className="rt-card rt-card--wide">
            <span className="rt-card__media">
              <SitePhoto
                name={item.photo}
                locale={locale}
                decorative
                sizes={`(max-width: 767px) ${stack ? '92vw' : '76vw'}, (max-width: 1023px) 46vw, ${columns === 2 ? '616px' : '402px'}`}
              />
            </span>
            <div className="rt-card__body">
              <h3 className={`rt-card__title${columns === 2 ? ' rt-card__title--lg' : ''}`}>{item.title}</h3>
              {item.text ? <div className="rt-card__text">{item.text}</div> : null}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * "What is …?" block: the question as the heading, a short answer of 40–60
 * words in large type (the part answer engines quote), then the detail.
 */
export function AnswerBlock({ id, title, answer, children }: { id: string; title: string; answer: ReactNode; children?: ReactNode }) {
  return (
    <div className="rt-answer">
      <h2 id={id} className="rt-t-h2">
        {title}
      </h2>
      <div>
        <p className="rt-answer__short">{answer}</p>
        {children ? <div className="rt-answer__more">{children}</div> : null}
      </div>
    </div>
  );
}

/** Numbered steps on one continuous pulse line. */
export function PulseSteps({ items, idPrefix }: { items: readonly { title: string; body: string }[]; idPrefix?: string }) {
  const cols = items.length === 4 ? 4 : items.length === 2 ? 2 : 3;
  return (
    <ol className="rt-pulse-steps" style={{ '--rt-cols': cols } as React.CSSProperties}>
      {items.map((step, i) => (
        <li key={step.title} id={idPrefix ? `${idPrefix}-${i + 1}` : undefined}>
          <h3>{step.title}</h3>
          <p>{step.body}</p>
        </li>
      ))}
    </ol>
  );
}

/** Closing panel, last block in <main>: the footer overlaps its lower edge. */
export function ClosingPanel({
  id,
  locale,
  title,
  lead,
  facts,
  photo = 'kapanis',
  children,
}: {
  id: string;
  locale: Lang;
  title: string;
  lead?: string;
  facts?: readonly string[];
  photo?: SiteImageName;
  /** Buttons or the e-mail capture, plus an optional small line. */
  children: ReactNode;
}) {
  return (
    <section className="rt-closing" aria-labelledby={id}>
      <div className="rt-closing__media">
        <SitePhoto name={photo} locale={locale} sizes="100vw" decorative />
      </div>
      <div className="rt-container">
        <div className="rt-closing__inner">
          <h2 id={id} className="rt-t-display">
            {title}
          </h2>
          {lead ? (
            <p className="rt-t-lead" style={{ color: 'rgba(255,255,255,.88)' }}>
              {lead}
            </p>
          ) : null}
          {facts && facts.length > 0 ? (
            <ul className="rt-closing__facts">
              {facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          ) : null}
          {children}
        </div>
      </div>
    </section>
  );
}
