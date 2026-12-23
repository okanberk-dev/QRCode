'use client';

import Link from 'next/link';
import { useId, useMemo, useState, type ReactNode } from 'react';
import {
  Bell,
  BookOpen,
  Building2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  CreditCard,
  Gift,
  LayoutGrid,
  Mail,
  MapPin,
  MessageSquareText,
  Plug,
  QrCode,
  Search,
  ShieldCheck,
  Store,
  TrendingUp,
  UserPlus,
  UtensilsCrossed,
  X,
} from 'lucide-react';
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

const ICON: Record<string, ReactNode> = {
  business: <Building2 size={18} />,
  platforms: <Plug size={18} />,
  qr: <QrCode size={18} />,
  reply: <MessageSquareText size={18} />,
  alerts: <Bell size={18} />,
  google: <MapPin size={18} />,
  'qr-report': <QrCode size={18} />,
  analytics: <TrendingUp size={18} />,
  branches: <Store size={18} />,
  loyalty: <Gift size={18} />,
  attendance: <Clock size={18} />,
  menu: <UtensilsCrossed size={18} />,
  surveys: <ClipboardList size={18} />,
  audits: <ClipboardCheck size={18} />,
  team: <UserPlus size={18} />,
  modules: <LayoutGrid size={18} />,
  billing: <CreditCard size={18} />,
  privacy: <ShieldCheck size={18} />,
};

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
  },
} as const;

/** Left column: what you do first and what you read; right column: the everyday. */
const COLUMNS: readonly (readonly GuideGroup['id'][])[] = [
  ['setup', 'results', 'account'],
  ['daily', 'return'],
];

export default function GuideClient({
  locale,
  articles,
  hidden,
}: {
  locale: Locale;
  articles: readonly GuideArticle[];
  /** Tasks this business does not use (a clinic has no menu or loyalty card in its menu; hours are for managers). */
  hidden: readonly string[];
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

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
      <PageHeader title={t.title} />

      <div className="relative">
        <label htmlFor={inputId} className="sr-only">
          {t.search}
        </label>
        <Search
          size={20}
          aria-hidden="true"
          className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-[#737373]"
        />
        <input
          id={inputId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.search}
          autoComplete="off"
          enterKeyHint="search"
          className="h-14 w-full rounded-full border-0 bg-white pl-[52px] pr-14 text-[16px] text-pn-ink placeholder:text-[#737373] focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-pn-ink max-sm:bg-[#F6F6F6] [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label={t.clear}
            className="absolute right-2 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-[#737373] hover:bg-pn-canvas hover:text-pn-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-pn-ink"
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
          <div className="mt-2.5 grid gap-2.5 lg:grid-cols-2">
            <p className="bz-card p-5 text-[15px] leading-[1.55] text-pn-ink sm:p-6">{t.none(query.trim())}</p>
            <StuckCard locale={locale} />
          </div>
        ) : (
          <div className="mt-2.5 grid items-start gap-2.5 lg:grid-cols-2">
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
                    <li key={a.slug} className="pn-list-row !py-3.5">
                      <a
                        href={`/${locale}/help/${a.slug}`}
                        target="_blank"
                        rel="noopener"
                        className="group min-w-0 flex-1"
                      >
                        <span className="block text-[15px] font-medium leading-snug text-pn-ink underline-offset-4 group-hover:underline">
                          {a.title}
                        </span>
                        <span className="mt-0.5 block text-[13px] leading-[1.5] text-[#737373]">{a.excerpt}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )
      ) : (
        <div className="mt-2.5 grid items-start gap-2.5 lg:grid-cols-2">
          {COLUMNS.map((ids, i) => (
            <div key={ids.join()} className="grid gap-2.5">
              {ids.map((id) => {
                const group = groups.find((g) => g.id === id);
                return group && group.tasks.length > 0 ? <GroupCard key={id} group={group} locale={locale} /> : null;
              })}
              {i === COLUMNS.length - 1 && <StuckCard locale={locale} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function GroupCard({ group, locale }: { group: GuideGroup; locale: Locale }) {
  const c = group[locale];
  const List = group.ordered ? 'ol' : 'ul';
  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby={`guide-${group.id}`}>
      <h2 id={`guide-${group.id}`} className="pn-card-title text-pn-ink">
        {c.title}
      </h2>
      {c.body && <p className="mt-1 text-[14px] leading-[1.55] text-[#737373]">{c.body}</p>}
      <List className="pn-list mt-2">
        {group.tasks.map((task, i) => (
          <TaskRow key={task.id} task={task} locale={locale} step={group.ordered ? i + 1 : undefined} />
        ))}
      </List>
    </section>
  );
}

/** The row opens the screen; "Anlatım" opens the help article beside the panel. */
function TaskRow({ task, locale, step }: { task: GuideTask; locale: Locale; step?: number }) {
  const t = COPY[locale];
  const c = task[locale];
  const articleHref = task.article ? `/${locale}/help/${task.article}` : null;
  const lead = (
    <>
      <span
        aria-hidden="true"
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pn-canvas text-[15px] font-medium text-pn-ink max-sm:bg-white"
      >
        {step ?? ICON[task.id]}
      </span>
      <span className="min-w-0">
        <span className="block text-[15px] font-medium leading-snug text-pn-ink underline-offset-4 group-hover:underline">
          {c.title}
        </span>
        <span className="mt-0.5 block text-[13px] leading-[1.5] text-[#737373]">{c.body}</span>
      </span>
    </>
  );
  return (
    <li className="pn-list-row !items-start !py-4">
      {task.path ? (
        <Link href={`/${locale}/dashboard${task.path}`} className="group flex min-w-0 flex-1 items-start gap-3.5">
          {lead}
        </Link>
      ) : (
        <a
          href={articleHref ?? undefined}
          target="_blank"
          rel="noopener"
          className="group flex min-w-0 flex-1 items-start gap-3.5"
        >
          {lead}
        </a>
      )}
      {articleHref && (
        <a
          href={articleHref}
          target="_blank"
          rel="noopener"
          aria-label={t.articleOf(c.title)}
          className="-mr-2 -mt-1.5 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-2 text-[13px] text-[#525252] underline-offset-4 hover:text-pn-ink hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-pn-ink max-sm:min-w-11 max-sm:justify-center"
        >
          <BookOpen size={16} aria-hidden="true" />
          <span className="max-sm:sr-only">{t.article}</span>
        </a>
      )}
    </li>
  );
}

function StuckCard({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  return (
    <section className="bz-card p-5 sm:p-6">
      <h2 className="pn-card-title text-pn-ink">{t.stuckTitle}</h2>
      <p className="mt-1 text-[14px] leading-[1.55] text-[#737373]">{t.stuckBody(SUPPORT_HOURS[locale])}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={`mailto:${SUPPORT_EMAIL}`} className="bz-btn-primary">
          <Mail size={16} aria-hidden="true" />
          {t.write}
        </a>
        <a href={`/${locale}/help`} target="_blank" rel="noopener" className="bz-btn">
          {t.help}
        </a>
      </div>
    </section>
  );
}
