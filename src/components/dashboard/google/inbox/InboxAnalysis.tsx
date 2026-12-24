'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { ReputationHealthCard } from '@/components/dashboard/google-reviews/ReputationHealthCard';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import { type ReviewInsights } from '@/lib/google-review-inbox';
import { describeChange, formatDuration } from '@/lib/feedback-metrics';

const TONE = { good: 'text-pn-positive', bad: 'text-pn-negative', neutral: 'text-pn-muted' } as const;

/**
 * "Analiz" tab of the Google reply inbox (CLAUDE.md §54): new reviews, reply
 * time, star distribution, frequent words and the health score, all computed on
 * the server from every stored review. Mounted only while the tab is open.
 */
export function InboxAnalysis({
  restaurantId,
  locale,
  refreshKey,
  profileSlot,
  showHealthCard = true,
}: {
  restaurantId: string;
  locale: 'tr' | 'en';
  /** Changes when the list changed (a reply was sent) so the numbers follow. */
  refreshKey: number;
  /** The Google Maps profile (rating + checklist). */
  profileSlot?: ReactNode;
  /**
   * The snapshot-based health score. Off on the Google İşletme Profili page,
   * where the live "Google işletme sağlığı" card already gives the score, so
   * the owner never sees two scores that disagree.
   */
  showHealthCard?: boolean;
}) {
  const isTr = locale === 'tr';
  const [stats, setStats] = useState<ReviewInsights | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(false);
    fetch(`/api/restaurants/${restaurantId}/google/business/inbox/stats`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data: ReviewInsights) => {
        if (!cancelled) setStats(data);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [restaurantId, refreshKey, attempt]);

  if (error) {
    return (
      <section className="bz-card p-5 sm:p-6">
        <p role="alert" className="text-[15px] text-pn-ink">
          {isTr ? 'Analiz yüklenemedi.' : 'The analysis could not be loaded.'}
        </p>
        <button type="button" className="bz-btn mt-4" onClick={() => setAttempt((n) => n + 1)}>
          {isTr ? 'Yeniden dene' : 'Try again'}
        </button>
      </section>
    );
  }
  if (!stats) {
    return (
      <section className="bz-card space-y-4 p-5 sm:p-6" aria-busy="true">
        <span className="sr-only">{isTr ? 'Hesaplanıyor' : 'Calculating'}</span>
        <SkBox className="h-6 w-40" />
        <SkBox className="h-9 w-24" />
        <SkBox className="h-24 w-full" />
      </section>
    );
  }

  const fmt = (n: number) => n.toLocaleString(isTr ? 'tr-TR' : 'en-US');
  const max = Math.max(1, ...stats.distribution.map((d) => d.count));
  const rt = stats.responseTime;
  const time = (hours: number) => formatDuration(hours * 3600_000, isTr);
  const change =
    rt.currentHours != null && rt.previousHours != null
      ? describeChange(rt.currentHours, rt.previousHours, { isTr, lowerIsBetter: true })
      : null;
  const changeWord = !change?.arrow
    ? ''
    : change.tone === 'good'
      ? isTr ? ' daha hızlı' : ' faster'
      : isTr ? ' daha yavaş' : ' slower';
  const numbers: Array<{ label: string; value: string; note: ReactNode }> = [
    {
      label: isTr ? 'Yeni yorum' : 'New reviews',
      value: fmt(stats.newLast30),
      note: isTr ? `Önceki 30 gün: ${fmt(stats.newPrev30)}` : `Previous 30 days: ${fmt(stats.newPrev30)}`,
    },
    {
      label: isTr ? 'Yanıt süresi (ortanca)' : 'Reply time (median)',
      value: rt.currentHours != null ? time(rt.currentHours) : '–',
      note:
        rt.currentHours == null ? (
          isTr ? 'Son 30 günün yorumlarına yanıt yok' : 'No replies to reviews of the last 30 days'
        ) : change && rt.previousHours != null ? (
          <>
            <span className={TONE[change.tone]}>
              {change.text}
              {changeWord}
            </span>
            {isTr ? ` (önceki 30 gün ${time(rt.previousHours)})` : ` (previous 30 days ${time(rt.previousHours)})`}
          </>
        ) : null,
    },
    {
      label: isTr ? 'Yanıt oranı' : 'Reply rate',
      value: isTr ? `%${stats.replyRate ?? 0}` : `${stats.replyRate ?? 0}%`,
      note: isTr ? 'Bütün yorumlarda' : 'Over all reviews',
    },
  ];

  return (
    <div className="space-y-3">
      <section className="bz-card p-5 sm:p-6" aria-labelledby="gr-last30">
        <header className="pn-card-head">
          <h2 id="gr-last30" className="pn-card-title text-pn-ink">
            {isTr ? 'Son 30 gün' : 'Last 30 days'}
          </h2>
        </header>
        <dl className="max-sm:divide-y max-sm:divide-pn-line sm:grid sm:grid-cols-3 sm:divide-x sm:divide-pn-line">
          {numbers.map((n) => (
            // Phones: name and note on the left, the number on the right.
            <div
              key={n.label}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-3 first:pt-0 last:pb-0 sm:block sm:px-6 sm:py-0 sm:first:pl-0"
            >
              <dt className="text-[14px] text-pn-ink sm:text-pn-muted">{n.label}</dt>
              <dd className="row-span-2 text-[24px] font-medium leading-tight tabular-nums text-pn-ink sm:mt-1 sm:text-[28px]">
                {n.value}
              </dd>
              {n.note && <dd className="col-start-1 mt-0.5 text-[13px] leading-[1.45] text-pn-muted">{n.note}</dd>}
            </div>
          ))}
        </dl>
        {rt.backlogReplies > 0 && (
          <p className="mt-4 text-[13px] text-pn-muted">
            {isTr
              ? `Eski yorumlara verilen ${fmt(rt.backlogReplies)} yanıt süreye katılmadı.`
              : `${fmt(rt.backlogReplies)} replies to older reviews are not part of the time.`}
          </p>
        )}
      </section>

      <div className="grid gap-3 lg:grid-cols-2">
        <section className="bz-card p-5 sm:p-6" aria-labelledby="gr-stars">
          <header className="pn-card-head">
            <h2 id="gr-stars" className="pn-card-title text-pn-ink">
              {isTr ? 'Puan dağılımı' : 'Rating mix'}
            </h2>
          </header>
          <ul className="space-y-3">
            {stats.distribution.map((d) => (
              <li key={d.rating} className="flex items-center gap-3 text-[14px]">
                <span className="w-14 shrink-0 text-pn-ink">{isTr ? `${d.rating} yıldız` : `${d.rating} star${d.rating === 1 ? '' : 's'}`}</span>
                <span className="pn-share flex-1" aria-hidden="true">
                  <span style={{ width: `${(d.count / max) * 100}%` }} />
                </span>
                <span className="w-10 shrink-0 text-right tabular-nums text-pn-muted">{fmt(d.count)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="bz-card p-5 sm:p-6" aria-labelledby="gr-words">
          <header className="pn-card-head">
            <h2 id="gr-words" className="pn-card-title text-pn-ink">
              {isTr ? 'Sık geçen kelimeler' : 'Frequent words'}
            </h2>
          </header>
          {stats.keywords.length === 0 ? (
            <p className="text-[14px] text-pn-muted">
              {isTr ? 'Henüz yeterli yorum metni yok.' : 'Not enough review text yet.'}
            </p>
          ) : (
            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[15px] text-pn-ink">
              {stats.keywords.map((k) => (
                <li key={k.word}>
                  <span className={k.sentiment === 'neg' ? 'text-pn-negative' : ''}>{k.word}</span>{' '}
                  <span className="tabular-nums text-pn-muted">{k.mentions}</span>
                </li>
              ))}
            </ul>
          )}
          {stats.keywords.some((k) => k.sentiment === 'neg') && (
            <p className="mt-4 text-[13px] text-pn-muted">
              {isTr ? 'Kırmızı olanlar düşük puanlı yorumlarda geçiyor.' : 'The red ones come up in low-rated reviews.'}
            </p>
          )}
        </section>
      </div>

      {showHealthCard && <ReputationHealthCard restaurantId={restaurantId} locale={locale} />}
      {profileSlot}
    </div>
  );
}
