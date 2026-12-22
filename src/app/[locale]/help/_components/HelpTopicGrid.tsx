import Link from 'next/link';

export interface HelpTopicLink {
  slug: string;
  title: string;
  count: number;
}

const COPY = {
  tr: { topics: 'Konular', articles: (n: number) => `${n} makale` },
  en: { topics: 'Topics', articles: (n: number) => `${n} article${n === 1 ? '' : 's'}` },
} as const;

/** Topic links under the search box when there is nothing to list yet. */
export default function HelpTopicGrid({ locale, topics }: { locale: 'tr' | 'en'; topics: HelpTopicLink[] }) {
  const copy = COPY[locale];
  return (
    <div className="mt-12">
      <h2 className="rt-t-h3">{copy.topics}</h2>
      <ul className="rt-ruled mt-8">
        {topics.map((topic) => (
          <li key={topic.slug}>
            <h3>
              <Link href={`/${locale}/help/category/${topic.slug}`} className="rt-link">
                {topic.title}
              </Link>
            </h3>
            <p>{copy.articles(topic.count)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
