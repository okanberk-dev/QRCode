import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { TOPIC_MIN_MENTIONS, topicSentimentText } from '@/lib/feedback-metrics';

/**
 * "Müşteriler neden bahsediyor" on the owner home: the week's summary in one or
 * two sentences, then the topics of the written feedback with how much of it was
 * positive. Both come from the AI analysis of the last 30 days (cached; the page
 * never waits for it).
 */
export interface HomeTopic {
  theme: string;
  count: number;
  sentimentPositivePct?: number | null;
  sentimentNeutralPct?: number | null;
  sentimentNegativePct?: number | null;
}

export function TopicsCard({
  summary,
  topics,
  href,
  isTr,
  className = '',
}: {
  summary?: string;
  topics: HomeTopic[];
  href: string;
  isTr: boolean;
  className?: string;
}) {
  const top = topics[0]?.count ?? 1;
  return (
    <section className={`bz-card min-w-0 p-5 sm:p-6 ${className}`} aria-labelledby="home-topics">
      <header className="pn-card-head">
        <h2 id="home-topics" className="pn-card-title text-pn-ink">
          {isTr ? 'Müşteriler neden bahsediyor' : 'What customers talk about'}
        </h2>
        <Link href={href} className="pn-arrow-btn" aria-label={isTr ? 'Konuları analitikte aç' : 'Open topics in analytics'}>
          <ArrowUpRight size={18} aria-hidden="true" />
        </Link>
      </header>
      {summary && <p className="max-w-[64ch] text-[15px] leading-[1.55] text-pn-ink">{summary}</p>}
      <ul className={`grid gap-x-8 gap-y-4 sm:grid-cols-2 ${summary ? 'mt-5' : ''}`}>
        {topics.slice(0, 6).map((t) => {
          const hasSentiment = typeof t.sentimentPositivePct === 'number';
          const pos = hasSentiment ? (t.sentimentPositivePct as number) : 0;
          const neu = hasSentiment ? (t.sentimentNeutralPct ?? 0) : 0;
          const neg = hasSentiment ? (t.sentimentNegativePct ?? Math.max(0, 100 - pos - neu)) : 0;
          // 1–2 mentions: too little to read a share from.
          const thin = t.count < TOPIC_MIN_MENTIONS;
          return (
            <li key={t.theme} className="min-w-0">
              <span className="flex items-baseline justify-between gap-3 text-[14px]">
                <span className="min-w-0 truncate font-medium text-pn-ink">{t.theme}</span>
                <span className="shrink-0 text-[13px] text-pn-muted">
                  {t.count} {isTr ? 'kez' : t.count === 1 ? 'mention' : 'mentions'}
                </span>
              </span>
              {hasSentiment && !thin ? (
                <>
                  <span className="mt-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
                    {pos > 0 && <span className="h-full rounded-full bg-pn-olive" style={{ width: `${pos}%` }} />}
                    {neu > 0 && <span className="h-full rounded-full bg-pn-line-strong" style={{ width: `${neu}%` }} />}
                    {neg > 0 && <span className="h-full rounded-full bg-pn-negative" style={{ width: `${neg}%` }} />}
                  </span>
                  <span className="mt-1.5 block text-[13px] text-pn-muted">{topicSentimentText(pos, neg, isTr)}</span>
                </>
              ) : (
                <span className="pn-share mt-2" aria-hidden="true">
                  <span style={{ width: `${Math.max(8, (t.count / top) * 100)}%` }} />
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default TopicsCard;
