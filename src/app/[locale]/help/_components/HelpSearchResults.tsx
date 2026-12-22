'use client';

import { useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import HelpSearchBar from '@/components/marketing/HelpSearchBar';
import { helpQueryWords, scoreHelpMatch } from '@/lib/help-search';
import HelpArticleRows from './HelpArticleRows';
import HelpTopicGrid, { type HelpTopicLink } from './HelpTopicGrid';

/**
 * Client side of /help/search. The page is static, so the query is read
 * from the URL here (inside <Suspense>) and matched against a small index
 * the server page passes in. Same matching rules as the server helper:
 * every word must appear; title matches rank first.
 */

export interface HelpSearchEntry {
  slug: string;
  categoryTitle: string;
  title: string;
  excerpt: string;
  searchText: string;
  titleText: string;
}

export type HelpSearchTopic = HelpTopicLink;

const COPY = {
  tr: {
    results: (n: number, q: string) => `“${q}” için ${n} sonuç`,
    none: (q: string) => `“${q}” için sonuç bulunamadı`,
    noneHint: 'Daha kısa ya da farklı bir kelime deneyin veya aşağıdaki konulara göz atın.',
    empty: 'Aramak için yukarıya bir konu yazın ya da aşağıdan bir konu seçin.',
  },
  en: {
    results: (n: number, q: string) => `${n} result${n === 1 ? '' : 's'} for “${q}”`,
    none: (q: string) => `No results for “${q}”`,
    noneHint: 'Try a shorter or different word, or browse the topics below.',
    empty: 'Type a topic above to search, or pick a topic below.',
  },
} as const;

function useQuery() {
  const params = useSearchParams();
  return (params.get('q') ?? '').trim().slice(0, 100);
}

/** Search box pre-filled with the current query. */
export function HelpSearchQueryBar({ locale }: { locale: 'tr' | 'en' }) {
  const q = useQuery();
  return <HelpSearchBar key={q} locale={locale} initial={q} />;
}

export default function HelpSearchResults({
  locale,
  entries,
  topics,
}: {
  locale: 'tr' | 'en';
  entries: HelpSearchEntry[];
  topics: HelpSearchTopic[];
}) {
  const q = useQuery();
  const copy = COPY[locale];

  const results = useMemo(() => {
    const words = helpQueryWords(q);
    if (words.length === 0) return [];
    return entries
      .map((entry, index) => ({ entry, index, score: scoreHelpMatch(words, entry.searchText, entry.titleText) }))
      .filter((hit): hit is { entry: HelpSearchEntry; index: number; score: number } => hit.score !== null)
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .map((hit) => hit.entry);
  }, [q, entries]);

  if (!q) {
    return (
      <div aria-live="polite">
        <p className="rt-t-body-lg rt-t-muted">{copy.empty}</p>
        <HelpTopicGrid locale={locale} topics={topics} />
      </div>
    );
  }

  if (results.length === 0) {
    return (
      <div aria-live="polite">
        <h2 className="rt-t-h2">{copy.none(q)}</h2>
        <p className="rt-t-body-lg rt-t-muted mt-4">{copy.noneHint}</p>
        <HelpTopicGrid locale={locale} topics={topics} />
      </div>
    );
  }

  return (
    <div>
      <h2 className="rt-t-h2 mb-10" aria-live="polite">
        {copy.results(results.length, q)}
      </h2>
      <HelpArticleRows
        locale={locale}
        items={results.map((entry) => ({
          slug: entry.slug,
          title: entry.title,
          excerpt: entry.excerpt,
          note: entry.categoryTitle,
        }))}
      />
    </div>
  );
}
