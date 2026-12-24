'use client';

// "Sonuçlar" tab of the survey detail page: one card with the numbers, then one
// card per question. Every number comes from GET /api/surveys/[id]/analytics
// (lib/survey-analytics.ts) — this file only draws; it never recomputes a score.
//
// Never shows a fake "0" while loading. "No responses at all" and "none in this
// period" are told apart (the period starts at 30 days, so an old survey would
// otherwise read as empty). A survey without any response shows no period: there
// is nothing to filter. The table download sits in the page's header menu and
// follows the period chosen here (`range` lives in SurveyDetailClient).

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Locale } from '@/lib/translations';
import { EmptyState, ErrorState, InfoTip, Segmented } from '@/components/ui';
import { formatStampInTimeZone } from '@/lib/timezone';
import type { QuestionStats, SurveySummary } from '@/lib/survey-analytics';
import { CopySurveyLink } from './SurveyShareTab';
import type { DetailQuestionType, DetailSurvey } from './survey-owner-ui';

export type ResultsRange = '7d' | '30d' | '90d' | 'all';

interface AnalyticsResp {
  range: ResultsRange;
  summary: SurveySummary;
  perQuestion: QuestionStats[];
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: AnalyticsResp };

interface Props {
  locale: Locale;
  survey: DetailSurvey;
  publicUrl: string;
  range: ResultsRange;
  onRange: (range: ResultsRange) => void;
}

const RANGES: ResultsRange[] = ['7d', '30d', '90d', 'all'];
/** Latest free-text answers shown before "show all". */
const TEXT_PREVIEW = 5;

export function ResultsPeriod({ locale, range, onRange, className }: { locale: Locale; range: ResultsRange; onRange: (range: ResultsRange) => void; className?: string }) {
  const isTr = locale === 'tr';
  return (
    <Segmented
      fill
      ariaLabel={isTr ? 'Dönem' : 'Period'}
      value={range}
      onChange={onRange}
      className={className}
      items={RANGES.map((id) => ({
        id,
        label: id === 'all' ? (isTr ? 'Tümü' : 'All') : isTr ? `${Number.parseInt(id, 10)} gün` : `${Number.parseInt(id, 10)} days`,
      }))}
    />
  );
}

export default function SurveyResultsTab({ locale, survey, publicUrl, range, onRange }: Props) {
  const isTr = locale === 'tr';
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [tick, setTick] = useState(0);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    (async () => {
      try {
        const res = await fetch(`/api/surveys/${survey.id}/analytics?range=${range}`, {
          credentials: 'include',
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('analytics_failed');
        const data = (await res.json()) as AnalyticsResp;
        if (!controller.signal.aborted) setState({ status: 'ready', data });
      } catch {
        if (!controller.signal.aborted) setState({ status: 'error' });
      }
    })();
    return () => controller.abort();
  }, [survey.id, range, tick]);

  const num = useCallback(
    (n: number, digits = 1) =>
      n.toLocaleString(isTr ? 'tr-TR' : 'en-US', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }),
    [isTr],
  );

  const percent = (n: number) => (isTr ? `%${n}` : `${n}%`);
  const answersText = (n: number) => (isTr ? `${n} yanıt` : `${n} ${n === 1 ? 'answer' : 'answers'}`);
  const neverAnswered = survey._count.responses === 0 && !(state.status === 'ready' && state.data.summary.responsesAllTime > 0);

  if (neverAnswered && state.status !== 'error') {
    return (
      <section className="bz-card p-5 sm:p-6">
        <EmptyState
          title={isTr ? 'Henüz yanıt yok' : 'No responses yet'}
          body={
            survey.isPublished
              ? isTr
                ? 'Linki paylaşınca sonuçlar burada görünür.'
                : 'Results appear here once you share the link.'
              : isTr
                ? 'Anketi yayınlayınca sonuçlar burada görünür.'
                : 'Results appear here once the survey is published.'
          }
          action={survey.isPublished ? <CopySurveyLink url={publicUrl} locale={locale} primary /> : undefined}
        />
      </section>
    );
  }

  return (
    <div className="space-y-3">
      {state.status === 'loading' && <ResultsSkeleton />}

      {state.status === 'error' && (
        <ErrorState
          title={isTr ? 'Sonuçlar yüklenemedi' : "Couldn't load the results"}
          body={isTr ? 'Bağlantınızı kontrol edip yeniden deneyin.' : 'Check your connection and try again.'}
          retryLabel={isTr ? 'Yeniden dene' : 'Try again'}
          onRetry={() => setTick((n) => n + 1)}
        />
      )}

      {state.status === 'ready' && state.data.summary.responses === 0 && (
        <section className="bz-card p-5 sm:p-6">
          <EmptyState
            title={isTr ? 'Bu dönemde yanıt yok' : 'No responses in this period'}
            body={
              state.data.summary.lastResponseAt
                ? isTr
                  ? `Son yanıt ${formatStampInTimeZone(state.data.summary.lastResponseAt, locale)}.`
                  : `The last one came ${formatStampInTimeZone(state.data.summary.lastResponseAt, locale)}.`
                : undefined
            }
            action={
              <button type="button" onClick={() => onRange('all')} className="bz-btn-primary">
                {isTr ? 'Bütün yanıtları göster' : 'Show all responses'}
              </button>
            }
          />
        </section>
      )}

      {state.status === 'ready' && state.data.summary.responses > 0 && (
        <>
          <Numbers summary={state.data.summary} locale={locale} num={num} />
          <ul className="grid gap-3 lg:grid-cols-2">
            {state.data.perQuestion.map((pq) => {
              const type = (survey.questions.find((q) => q.id === pq.id)?.type ?? pq.type) as DetailQuestionType;
              return (
                <li key={pq.id} className="bz-card min-w-0 p-5 sm:p-6">
                  <h2 className="text-[17px] leading-[1.35] text-pn-ink">{pq.text}</h2>
                  <p className="mt-0.5 text-[13px] text-pn-muted">{pq.count === 0 ? (isTr ? 'Henüz yanıt yok' : 'No answers yet') : answersText(pq.count)}</p>
                  {pq.count > 0 && (
                    <div className="mt-4">
                      {type === 'rating' ? (
                        <RatingBlock pq={pq} num={num} percent={percent} isTr={isTr} />
                      ) : type === 'nps' ? (
                        <NpsBlock pq={pq} percent={percent} isTr={isTr} />
                      ) : type === 'multiple_choice' ? (
                        <ul className="space-y-3">
                          {(pq.ranked ?? []).map((row) => (
                            <BarRow key={row.option} label={row.option} value={row.count} share={percent(row.pct)} pct={row.pct} stacked />
                          ))}
                        </ul>
                      ) : (
                        <TextBlock
                          pq={pq}
                          locale={locale}
                          expanded={Boolean(expanded[pq.id])}
                          onToggle={() => setExpanded((prev) => ({ ...prev, [pq.id]: !prev[pq.id] }))}
                        />
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {state.data.summary.truncated && (
            <p className="px-1 text-[13px] text-pn-muted">
              {isTr ? 'Özet son 10.000 cevaba göre hesaplandı.' : 'The summary uses the latest 10,000 answers.'}
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** The whole survey in one row of numbers. */
function Numbers({ summary, locale, num }: { summary: SurveySummary; locale: Locale; num: (n: number, digits?: number) => string }) {
  const isTr = locale === 'tr';
  const items: Array<{ id: string; label: string; value: ReactNode; info?: string }> = [
    { id: 'responses', label: isTr ? 'Yanıt' : 'Responses', value: summary.responses },
  ];
  if (summary.rating) {
    items.push({
      id: 'rating',
      label: isTr ? 'Ortalama puan' : 'Average rating',
      value: num(summary.rating.avg),
      info: isTr ? 'Yıldızlı soruların ortalaması, 5 üzerinden.' : 'Average of the star questions, out of 5.',
    });
  }
  if (summary.nps) {
    items.push({
      id: 'nps',
      label: isTr ? 'Tavsiye skoru' : 'Recommend score',
      value: summary.nps.score > 0 ? `+${summary.nps.score}` : String(summary.nps.score),
      info: isTr
        ? 'Tavsiye edenlerin oranından tavsiye etmeyenlerin oranı çıkarılır; −100 ile +100 arasındadır.'
        : 'The share who would recommend you minus the share who would not; from −100 to +100.',
    });
  }
  if (summary.withContact !== null) {
    items.push({
      id: 'contact',
      label: isTr ? 'İletişim bırakan' : 'Left contact details',
      value: summary.withContact,
      info: isTr ? 'E-posta ya da telefon bırakanlar. Listesi indirilen tabloda.' : 'Customers who left an email or phone. The downloaded table lists them.',
    });
  }
  return (
    <section className="bz-card p-5 sm:p-6" aria-label={isTr ? 'Özet' : 'Summary'}>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 md:flex md:flex-wrap md:gap-x-16">
        {items.map((item) => (
          <div key={item.id} className="min-w-0">
            <dt className="flex items-center gap-1 text-[13px] text-pn-muted">
              {item.label}
              {item.info && <InfoTip label={item.label} text={item.info} isTr={isTr} />}
            </dt>
            <dd className="pn-num mt-0.5 text-[26px] leading-[1.2] text-pn-ink">{item.value}</dd>
          </div>
        ))}
      </dl>
      {summary.lastResponseAt && (
        <p className="mt-4 text-[13px] text-pn-muted">
          {isTr ? `Son yanıt ${formatStampInTimeZone(summary.lastResponseAt, locale)}` : `Last response ${formatStampInTimeZone(summary.lastResponseAt, locale)}`}
        </p>
      )}
    </section>
  );
}

/** Same footprint as the loaded tab: the numbers and two question cards. */
function ResultsSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true">
      <div className="bz-card grid grid-cols-2 gap-x-6 gap-y-4 p-5 sm:p-6 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="block space-y-2">
            <span className="bz-skeleton block h-3.5 w-20" />
            <span className="bz-skeleton block h-7 w-12" />
          </span>
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="bz-card space-y-3 p-5 sm:p-6">
            <span className="bz-skeleton block h-5 w-3/4" />
            <span className="bz-skeleton block h-3.5 w-20" />
            {[0, 1, 2, 3].map((n) => (
              <span key={n} className="bz-skeleton block h-3 w-full" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function BarRow({
  label,
  spoken,
  value,
  share,
  pct,
  stacked = false,
}: {
  label: string;
  spoken?: string;
  value: number;
  share: string;
  pct: number;
  /** Written options need the whole width: the bar goes under them. */
  stacked?: boolean;
}) {
  const bar = (
    <span aria-hidden="true" className={`block h-2 overflow-hidden rounded-full bg-pn-line ${stacked ? 'mt-1.5' : 'flex-1'}`}>
      <span className="block h-full rounded-full bg-pn-accent" style={{ width: `${pct}%` }} />
    </span>
  );
  const numbers = (
    <span className="flex shrink-0 justify-end gap-3 text-right tabular-nums">
      <span className="w-8 text-pn-muted">{value}</span>
      <span className="w-11 text-pn-ink">{share}</span>
    </span>
  );
  return stacked ? (
    <li className="text-[14px] leading-[1.4]">
      <span className="flex items-baseline justify-between gap-4">
        <span className="min-w-0 text-pn-ink">{label}</span>
        {numbers}
      </span>
      {bar}
    </li>
  ) : (
    <li className="flex items-center gap-3 text-[14px] leading-[1.4]">
      <span className="w-3 shrink-0 tabular-nums text-pn-ink" aria-hidden={spoken ? true : undefined}>
        {label}
      </span>
      {spoken && <span className="sr-only">{spoken}</span>}
      {bar}
      {numbers}
    </li>
  );
}

function RatingBlock({
  pq,
  num,
  percent,
  isTr,
}: {
  pq: QuestionStats;
  num: (n: number, digits?: number) => string;
  percent: (n: number) => string;
  isTr: boolean;
}) {
  const distribution = pq.distribution ?? {};
  const total = [1, 2, 3, 4, 5].reduce((sum, s) => sum + (distribution[String(s)] ?? 0), 0);
  return (
    <>
      <p className="mb-3 text-pn-ink">
        <span className="pn-num text-[26px] leading-none">{num(pq.avg ?? 0)}</span>
        <span className="ml-1.5 text-[13px] text-pn-muted">{isTr ? '5 yıldız üzerinden' : 'out of 5 stars'}</span>
      </p>
      <ul className="space-y-2">
        {[5, 4, 3, 2, 1].map((s) => {
          const count = distribution[String(s)] ?? 0;
          const pct = total === 0 ? 0 : Math.round((count * 100) / total);
          return <BarRow key={s} label={String(s)} spoken={isTr ? `${s} yıldız` : `${s} stars`} value={count} share={percent(pct)} pct={pct} />;
        })}
      </ul>
    </>
  );
}

function NpsBlock({ pq, percent, isTr }: { pq: QuestionStats; percent: (n: number) => string; isTr: boolean }) {
  const nps = pq.nps;
  if (!nps || nps.total === 0) return null;
  const segments = [
    { key: 'promoter', tone: 'bg-pn-accent', label: isTr ? 'Tavsiye eder' : 'Would recommend', range: '9–10', count: nps.promoters, pct: nps.promoterPct },
    { key: 'passive', tone: 'bg-pn-muted/40', label: isTr ? 'Kararsız' : 'Unsure', range: '7–8', count: nps.passives, pct: nps.passivePct },
    { key: 'detractor', tone: 'bg-pn-negative', label: isTr ? 'Tavsiye etmez' : 'Would not recommend', range: '0–6', count: nps.detractors, pct: nps.detractorPct },
  ];
  return (
    <>
      <p className="mb-3 text-pn-ink">
        <span className="pn-num text-[26px] leading-none">{nps.score > 0 ? `+${nps.score}` : nps.score}</span>
        <span className="ml-1.5 text-[13px] text-pn-muted">{isTr ? 'tavsiye skoru' : 'recommend score'}</span>
      </p>
      <div aria-hidden="true" className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full">
        {segments
          .filter((s) => s.pct > 0)
          .map((s) => (
            <span key={s.key} className={s.tone} style={{ flex: `${s.pct} 1 0` }} />
          ))}
      </div>
      <ul className="mt-3 space-y-2">
        {segments.map((s) => (
          <li key={s.key} className="flex items-center gap-2.5 text-[14px] leading-[1.4]">
            <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${s.tone}`} />
            <span className="min-w-0 flex-1 text-pn-ink">
              {s.label} <span className="text-[13px] text-pn-muted">{s.range}</span>
            </span>
            <span className="w-8 text-right tabular-nums text-pn-muted">{s.count}</span>
            <span className="w-11 text-right tabular-nums text-pn-ink">{percent(s.pct)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function TextBlock({ pq, locale, expanded, onToggle }: { pq: QuestionStats; locale: Locale; expanded: boolean; onToggle: () => void }) {
  const isTr = locale === 'tr';
  const items = pq.sampleItems ?? [];
  const visible = expanded ? items : items.slice(0, TEXT_PREVIEW);
  return (
    <>
      <ul className="pn-list -mt-2">
        {visible.map((item, i) => (
          <li key={`${item.at}-${i}`} className="py-3">
            <p className="break-words text-[14px] leading-[1.5] text-pn-ink">{item.text}</p>
            <p className="mt-0.5 text-[13px] text-pn-muted">{formatStampInTimeZone(item.at, locale)}</p>
          </li>
        ))}
      </ul>
      {items.length > TEXT_PREVIEW && (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className="inline-flex min-h-[44px] items-center text-[14px] text-pn-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
        >
          {expanded ? (isTr ? 'Daha az göster' : 'Show fewer') : isTr ? `${items.length} yanıtın hepsini göster` : `Show all ${items.length} answers`}
        </button>
      )}
    </>
  );
}
