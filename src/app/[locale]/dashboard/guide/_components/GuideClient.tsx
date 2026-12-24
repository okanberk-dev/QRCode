'use client';

import Link from 'next/link';
import { useId, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { PageHeader } from '@/components/ui';
import { GUIDE_GROUPS, type GuideGroup, type GuideTask } from '@/lib/guide-tasks';
import { helpQueryWords, normalizeHelpSearchText, scoreHelpMatch } from '@/lib/help-search';
import { SUPPORT_EMAIL, SUPPORT_HOURS } from '@/lib/company-constants';

type Locale = 'tr' | 'en';

export interface GuideArticle {
  slug: string;
  title: string;
  excerpt: string;
  /** Extra search words of the article. */
  tags: string;
}

const COPY = {
  tr: {
    title: 'Kılavuz',
    search: 'Ne yapmak istiyorsunuz?',
    clear: 'Aramayı temizle',
    article: 'Anlatım',
    articleOf: (title: string) => `${title}: anlatım, yeni sekmede açılır`,
    inPanel: 'Panelde',
    inHelp: 'Yardım merkezinde',
    none: (q: string) => `“${q}” için bir şey bulamadık. Başka bir kelime deneyin ya da bize yazın.`,
    results: (n: number) => `${n} sonuç`,
    stuckTitle: 'Bulamadınız mı?',
    stuckBody: (hours: string) => `Yazın, birlikte bakalım. ${hours}`,
    write: 'Bize yaz',
    help: 'Yardım merkezi',
    done: 'Yapıldı',
    setupDone: 'İlk kurulum tamam',
    showSteps: 'Adımları göster',
  },
  en: {
    title: 'Guide',
    search: 'What do you want to do?',
    clear: 'Clear search',
    article: 'How to',
    articleOf: (title: string) => `${title}: how to, opens in a new tab`,
    inPanel: 'In the panel',
    inHelp: 'In the help center',
    none: (q: string) => `Nothing found for “${q}”. Try another word or write to us.`,
    results: (n: number) => `${n} ${n === 1 ? 'result' : 'results'}`,
    stuckTitle: 'Not here?',
    stuckBody: (hours: string) => `Write to us and we will look at it together. ${hours}`,
    write: 'Write to us',
    help: 'Help center',
    done: 'Done',
    setupDone: 'First setup is done',
    showSteps: 'Show the steps',
  },
} as const;

/** Left column: the everyday; right column: what you set up once. Setup leads until it is done, then it closes the list. */
const columns = (setupDone: boolean): readonly (readonly GuideGroup['id'][])[] =>
  setupDone
    ? [
        ['daily', 'results', 'setup'],
        ['return', 'account'],
      ]
    : [
        ['setup', 'results', 'account'],
        ['daily', 'return'],
      ];

export default function GuideClient({
  locale,
  articles,
  hidden,
  done = [],
}: {
  locale: Locale;
  articles: readonly GuideArticle[];
  /** Tasks this business does not use (a clinic has no menu or loyalty card in its menu; hours are for managers). */
  hidden: readonly string[];
  /** Setup steps the business in the bar has behind it. */
  done?: readonly string[];
}) {
  const t = COPY[locale];
  const [query, setQuery] = useState('');
  const inputId = useId();
  const words = useMemo(() => helpQueryWords(query), [query]);
  const searching = words.length > 0;

  const groups = useMemo(
    () => GUIDE_GROUPS.map((g) => ({ ...g, tasks: g.tasks.filter((task) => !hidden.includes(task.id)) })),
    [hidden],
  );

  const found = useMemo(() => {
    if (words.length === 0) return { tasks: [] as GuideTask[], articles: [] as GuideArticle[] };
    const tasks = groups
      .flatMap((g) => g.tasks)
      .map((task) => {
        const c = task[locale];
        return {
          task,
          score: scoreHelpMatch(
            words,
            normalizeHelpSearchText(`${c.title} ${c.body} ${c.words ?? ''}`),
            normalizeHelpSearchText(c.title),
          ),
        };
      })
      .filter((r) => r.score != null)
      .sort((a, b) => b.score! - a.score!)
      .map((r) => r.task);
    const matches = articles
      .map((article) => ({
        article,
        score: scoreHelpMatch(
          words,
          normalizeHelpSearchText(`${article.title} ${article.excerpt} ${article.tags}`),
          normalizeHelpSearchText(article.title),
        ),
      }))
      .filter((r) => r.score != null)
      .sort((a, b) => b.score! - a.score!)
      .slice(0, 8)
      .map((r) => r.article);
    return { tasks, articles: matches };
  }, [words, groups, articles, locale]);

  const total = found.tasks.length + found.articles.length;
  const cols = columns(!!groups.find((g) => g.ordered)?.tasks.every((task) => done.includes(task.id)));

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
      <PageHeader title={t.title} />

      <div className="relative">
        <label htmlFor={inputId} className="sr-only">
          {t.search}
        </label>
        <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-pn-muted" />
        <input
          id={inputId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.search}
          autoComplete="off"
          enterKeyHint="search"
          className="bz-input h-12 w-full !pl-11 !pr-12 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label={t.clear}
            className="pn-quiet-btn absolute right-0.5 top-1/2 -translate-y-1/2"
          >
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      <p className="sr-only" role="status">
        {searching ? t.results(total) : ''}
      </p>

      {searching ? (
        total === 0 ? (
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <p className="bz-card p-5 text-[15px] leading-[1.55] text-pn-ink sm:p-6">{t.none(query.trim())}</p>
            <StuckCard locale={locale} />
          </div>
        ) : (
          <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">
            {found.tasks.length > 0 && (
              <section className="bz-card p-5 sm:p-6">
                <h2 className="pn-card-title text-pn-ink">{t.inPanel}</h2>
                <ul className="pn-list mt-2">
                  {found.tasks.map((task) => (
                    <TaskRow key={task.id} task={task} locale={locale} />
                  ))}
                </ul>
              </section>
            )}
            {found.articles.length > 0 && (
              <section className="bz-card p-5 sm:p-6">
                <h2 className="pn-card-title text-pn-ink">{t.inHelp}</h2>
                <ul className="pn-list mt-2">
                  {found.articles.map((a) => (
                    <li key={a.slug} className="py-3 last:pb-0">
                      <a href={`/${locale}/help/${a.slug}`} target="_blank" rel="noopener" className="group block">
                        <span className="block text-[15px] font-medium leading-snug text-pn-ink underline-offset-4 group-hover:underline">
                          {a.title}
                        </span>
                        <span className="mt-0.5 block text-[13px] leading-[1.5] text-pn-muted">{a.excerpt}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )
      ) : (
        <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">
          {cols.map((ids, i) => (
            <div key={ids.join()} className="grid gap-3">
              {ids.map((id) => {
                const group = groups.find((g) => g.id === id);
                return group && group.tasks.length > 0 ? <GroupCard key={id} group={group} locale={locale} done={done} /> : null;
              })}
              {i === cols.length - 1 && <StuckCard locale={locale} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function GroupCard({ group, locale, done }: { group: GuideGroup; locale: Locale; done: readonly string[] }) {
  const t = COPY[locale];
  const c = group[locale];
  const List = group.ordered ? 'ol' : 'ul';
  const rows = (
    <List className="pn-list mt-1">
      {group.tasks.map((task) => (
        <TaskRow key={task.id} task={task} locale={locale} done={group.ordered && done.includes(task.id)} />
      ))}
    </List>
  );
  // The setup is behind them: one line, and the steps for whoever wants to look again.
  if (group.ordered && group.tasks.every((task) => done.includes(task.id))) {
    return (
      <details className="bz-card group/steps px-5 py-3 sm:px-6">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-[12px] text-[15px] font-medium text-pn-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-pn-ink [&::-webkit-details-marker]:hidden">
          {t.setupDone}
          <span className="text-[14px] font-normal underline underline-offset-4 group-open/steps:hidden">{t.showSteps}</span>
        </summary>
        {rows}
      </details>
    );
  }
  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby={`guide-${group.id}`}>
      <h2 id={`guide-${group.id}`} className="pn-card-title text-pn-ink">
        {c.title}
      </h2>
      {c.body && <p className="mt-1 text-[14px] leading-[1.55] text-pn-muted">{c.body}</p>}
      {rows}
    </section>
  );
}

/** The row opens the screen; "Anlatım" opens the help article beside the panel. */
function TaskRow({ task, locale, done = false }: { task: GuideTask; locale: Locale; done?: boolean }) {
  const t = COPY[locale];
  const c = task[locale];
  const articleHref = task.article ? `/${locale}/help/${task.article}` : null;
  const title =
    "text-[15px] font-medium leading-snug text-pn-ink underline-offset-4 before:absolute before:inset-0 before:content-[''] hover:underline focus-visible:outline-none focus-visible:underline";
  return (
    <li className="relative py-3 last:pb-0">
      <div className="flex items-start justify-between gap-4">
        {task.path ? (
          <Link href={`/${locale}/dashboard${task.path}`} className={title}>
            {c.title}
          </Link>
        ) : (
          <a href={articleHref ?? undefined} target="_blank" rel="noopener" className={title}>
            {c.title}
          </a>
        )}
        {done ? (
          <span className="shrink-0 text-[13px] leading-5 text-pn-muted">{t.done}</span>
        ) : (
          articleHref && (
            <a
              href={articleHref}
              target="_blank"
              rel="noopener"
              aria-label={t.articleOf(c.title)}
              className="relative shrink-0 text-[13px] leading-5 text-pn-muted underline-offset-4 before:absolute before:-inset-x-3 before:-inset-y-3 before:content-[''] hover:text-pn-ink hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-pn-ink"
            >
              {t.article}
            </a>
          )
        )}
      </div>
      <p className="mt-0.5 text-[13px] leading-[1.5] text-pn-muted">{c.body}</p>
    </li>
  );
}

function StuckCard({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  return (
    <section className="bz-card p-5 sm:p-6">
      <h2 className="pn-card-title text-pn-ink">{t.stuckTitle}</h2>
      <p className="mt-1 text-[14px] leading-[1.55] text-pn-muted">{t.stuckBody(SUPPORT_HOURS[locale])}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={`mailto:${SUPPORT_EMAIL}`} className="bz-btn">
          {t.write}
        </a>
        <a href={`/${locale}/help`} target="_blank" rel="noopener" className="bz-btn">
          {t.help}
        </a>
      </div>
    </section>
  );
}
