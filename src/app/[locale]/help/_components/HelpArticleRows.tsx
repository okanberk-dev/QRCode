import Link from 'next/link';

/** Article titles with their summary, one ruled row each (index, topic, search). */
export default function HelpArticleRows({
  locale,
  items,
  stack = false,
}: {
  locale: 'tr' | 'en';
  items: readonly { slug: string; title: string; excerpt: string; note?: string }[];
  /** Title above the summary instead of beside it (narrow columns). */
  stack?: boolean;
}) {
  return (
    <ul className={`rt-rows${stack ? ' rt-rows--stack' : ''} rt-help-rows`}>
      {items.map((item) => (
        <li key={item.slug}>
          <h3>
            <Link href={`/${locale}/help/${item.slug}`}>{item.title}</Link>
            {item.note ? <small>{item.note}</small> : null}
          </h3>
          <p>{item.excerpt}</p>
        </li>
      ))}
    </ul>
  );
}
