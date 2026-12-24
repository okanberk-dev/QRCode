'use client';

import { useEffect, useRef, useState } from 'react';
import PlanLockedNotice from '@/components/dashboard/plan/PlanLockedNotice';

// AI summary of one review: what went well, what to improve, whether they mean
// to come back. Backend: POST /api/feedback/[id]/summary (24 h cache, 30 a
// minute per owner). Starts as one quiet "Özetle" link: the AI call runs only
// when the owner asks (§15).

interface SummaryData {
  positives: string[];
  improvements: string[];
  returnIntent: 'high' | 'medium' | 'low';
  source: 'openai' | 'fallback';
  /** Pulse AI or AI analytics is off for the business. */
  disabled?: boolean;
}

export interface AiSummaryCardProps {
  feedbackId: string;
  isTr: boolean;
  /** Locale query param for AI prompt (TR/EN). */
  locale: 'tr' | 'en';
}

// Session cache: a review summarised once shows its result at once when it
// is opened again (no repeat request). `null` = nothing to show (fallback /
// empty). Errors are not cached. The parent keys this card by feedback id,
// so state below is read from the cache on mount.
const summaryCache = new Map<string, SummaryData | null>();

const INTENT_LABELS = {
  tr: { high: 'Yüksek', medium: 'Orta', low: 'Düşük' },
  en: { high: 'High', medium: 'Medium', low: 'Low' },
};

export function AiSummaryCard({ feedbackId, isTr, locale }: AiSummaryCardProps) {
  const cacheKey = `${feedbackId}:${locale}`;
  const [data, setData] = useState<SummaryData | null>(() => summaryCache.get(cacheKey) ?? null);
  // idle → the owner has not asked yet; done → asked (data or nothing to show).
  const [phase, setPhase] = useState<'idle' | 'loading' | 'done' | 'error' | 'off'>(() =>
    summaryCache.has(cacheKey) ? 'done' : 'idle',
  );
  // The parent keys this card by feedback id; guard a late answer anyway.
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  // On request only: the summary is an AI call, so opening a review never
  // spends tokens (same rule as reply drafts).
  const run = () => {
    if (phase === 'loading') return;
    setPhase('loading');
    fetch(`/api/feedback/${feedbackId}/summary?locale=${locale}`, { method: 'POST' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: SummaryData | null) => {
        if (!aliveRef.current) return;
        if (!d) {
          setPhase('error');
          return;
        }
        if (d.disabled) {
          // Module off in the plan: a plan notice, not "nothing to summarise".
          setPhase('off');
          return;
        }
        const usable = d.source === 'fallback' ? null : d;
        summaryCache.set(cacheKey, usable);
        setData(usable);
        setPhase('done');
      })
      .catch(() => {
        if (aliveRef.current) setPhase('error');
      });
  };

  if (phase === 'off') {
    return <PlanLockedNotice module="aiAnalytics" locale={locale} variant="inline" />;
  }

  const hasSignals =
    data !== null && data.positives.length + data.improvements.length + (data.returnIntent ? 1 : 0) > 0;

  if (phase !== 'done' || !data || !hasSignals) {
    const busy = phase === 'loading';
    if (phase === 'done') {
      return (
        <p className="mt-3 text-[14px] text-pn-muted" role="status">
          {isTr ? 'Bu yorumda özetlenecek bir şey bulunamadı.' : 'Nothing to summarise in this review.'}
        </p>
      );
    }
    return (
      <div className="mt-1 flex flex-wrap items-center gap-x-3">
        {phase === 'error' && (
          <p className="text-[14px] text-pn-negative" role="alert">
            {isTr ? 'Özet çıkarılamadı.' : 'The summary could not be prepared.'}
          </p>
        )}
        <button
          type="button"
          onClick={run}
          disabled={busy}
          aria-busy={busy || undefined}
          className="inline-flex min-h-11 items-center text-[14px] text-pn-muted underline underline-offset-4 transition-colors duration-150 hover:text-pn-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-ink"
        >
          {busy
            ? isTr
              ? 'Özetleniyor'
              : 'Summarising'
            : phase === 'error'
              ? isTr
                ? 'Yeniden dene'
                : 'Try again'
              : isTr
                ? 'AI ile özetle'
                : 'Summarise with AI'}
        </button>
      </div>
    );
  }

  const { positives, improvements, returnIntent } = data;
  const rows: Array<[string, string]> = [];
  if (positives.length > 0) rows.push([isTr ? 'İyi giden' : 'What went well', positives.join(', ')]);
  if (improvements.length > 0) rows.push([isTr ? 'Geliştirilecek' : 'To improve', improvements.join(', ')]);
  if (returnIntent) {
    rows.push([isTr ? 'Tekrar gelme isteği' : 'Likely to return', INTENT_LABELS[isTr ? 'tr' : 'en'][returnIntent]]);
  }

  return (
    <section className="mt-5" aria-label={isTr ? 'AI özeti' : 'AI summary'}>
      <h3 className="text-[15px] font-medium text-pn-ink">{isTr ? 'AI özeti' : 'AI summary'}</h3>
      <dl className="mt-1.5 grid gap-x-5 gap-y-1.5 text-[14px] leading-[1.5] sm:grid-cols-[auto_minmax(0,1fr)]">
        {rows.map(([term, text]) => (
          <div key={term} className="contents">
            <dt className="text-pn-muted">{term}</dt>
            <dd className="text-pn-ink max-sm:-mt-1 max-sm:mb-1">{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default AiSummaryCard;
