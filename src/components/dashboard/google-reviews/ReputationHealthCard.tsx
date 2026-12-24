'use client';

// Health score inside the Google reply inbox's "Analiz" (CLAUDE.md §43): the
// score of the last snapshot, how it moved since the first measurement (at
// least 14 days old and not zero, §57), what it is made of and what to fix.

import { useEffect, useState } from 'react';
import { HealthFixes, HealthPillarList, HealthScore } from '@/components/dashboard/google/HealthParts';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import type { Locale } from '@/lib/translations';
import type { RecommendationSeverity } from '@/lib/reputation/health-score';

interface HealthPayload {
  latestCapturedAt: string | null;
  score: number | null;
  scoreLabel: string | null;
  breakdown: { profile: number; responsiveness: number; reputation: number; overall: number } | null;
  baseline: { score: number; capturedAt: string } | null;
  previousMonthly: { score: number; capturedAt: string } | null;
  recommendations: Array<{
    id: string;
    severity: RecommendationSeverity;
    title: string;
    body: string;
    ctaLabel?: string;
    ctaHref?: string;
  }>;
  degraded?: boolean;
}

interface Props {
  restaurantId: string;
  locale: Locale;
}

export function ReputationHealthCard({ restaurantId, locale }: Props) {
  const isTr = locale !== 'en';
  const [data, setData] = useState<HealthPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/restaurants/${restaurantId}/reputation/health`)
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) {
          setError(isTr ? 'Sağlık puanı alınamadı.' : 'The health score could not be read.');
          return;
        }
        const json = (await res.json()) as HealthPayload;
        if (!cancelled) setData(json);
      })
      .catch(() => {
        if (!cancelled) setError(isTr ? 'Sağlık puanı alınamadı. Bağlantınızı kontrol edin.' : 'The health score could not be read. Check your connection.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [restaurantId, isTr]);

  const lang = isTr ? 'tr' : 'en';
  const title = isTr ? 'Google işletme sağlığı' : 'Google business health';

  if (loading) {
    return (
      <section className="bz-card space-y-4 p-5 sm:p-6" aria-busy="true">
        <span className="sr-only">{isTr ? 'Sağlık puanı hesaplanıyor' : 'Calculating the health score'}</span>
        <SkBox className="h-6 w-56 max-w-full" />
        <SkBox className="h-11 w-28" />
        <SkBox className="h-24 w-full" />
      </section>
    );
  }

  if (error || !data || data.score == null) {
    // Quiet: a business that has just connected has no snapshot yet.
    return (
      <section className="bz-card p-5 sm:p-6">
        <h2 className="pn-card-title text-pn-ink">{title}</h2>
        <p className="mt-1.5 max-w-[68ch] text-[14px] leading-[1.55] text-pn-muted">
          {error ??
            (isTr
              ? 'Yorumlar ve puanlar birikince burada görünür. İlk aylık rapor ay başında e-postanıza gelir.'
              : 'It shows up here as reviews and ratings add up. The first monthly report reaches you by e-mail at the start of the month.')}
        </p>
      </section>
    );
  }

  // §57 — a change is shown only when it means something: the first
  // measurement is at least 14 days old and the score actually moved
  // (a "0" right after connecting read as "Buaze did nothing").
  const baselineAgeDays = data.baseline?.capturedAt
    ? (Date.now() - Date.parse(data.baseline.capturedAt)) / 86_400_000
    : 0;
  const baselineDelta =
    data.baseline?.score != null && data.score != null && baselineAgeDays >= 14
      ? data.score - data.baseline.score
      : null;
  const previousDelta =
    data.previousMonthly?.score != null && data.score != null
      ? data.score - data.previousMonthly.score
      : null;
  const baselineDate = data.baseline?.capturedAt
    ? new Date(data.baseline.capturedAt).toLocaleDateString(isTr ? 'tr-TR' : 'en-US', { day: 'numeric', month: 'short' })
    : '';

  const signed = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n)}`;
  const changes = [
    baselineDelta ? `${isTr ? `İlk ölçümden (${baselineDate}) bu yana` : `Since the first check (${baselineDate})`} ${signed(baselineDelta)}` : null,
    previousDelta ? `${isTr ? 'geçen aydan beri' : 'since last month'} ${signed(previousDelta)}` : null,
  ].filter(Boolean);

  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby="gr-health">
      <header className="pn-card-head">
        <h2 id="gr-health" className="pn-card-title text-pn-ink">
          {title}
        </h2>
      </header>
      <HealthScore score={data.score} label={data.scoreLabel} locale={lang} />
      {changes.length > 0 && <p className="mt-2 text-[14px] text-pn-muted">{changes.join(', ')}.</p>}
      {data.breakdown && (
        <HealthPillarList
          className="mt-3"
          items={[
            { id: 'profile', label: isTr ? 'Profil' : 'Profile', value: data.breakdown.profile },
            { id: 'responsiveness', label: isTr ? 'Yanıt' : 'Replies', value: data.breakdown.responsiveness },
            { id: 'reputation', label: isTr ? 'İtibar' : 'Reputation', value: data.breakdown.reputation },
          ]}
        />
      )}
      {data.recommendations.length > 0 && (
        <>
          <h3 className="mt-6 text-[15px] font-medium text-pn-ink">{isTr ? 'Neyi düzeltmeli' : 'What to fix'}</h3>
          <HealthFixes
            locale={lang}
            fixes={data.recommendations.map((r) => ({
              id: r.id,
              title: r.title,
              body: r.body,
              severity: r.severity,
              href: r.ctaHref,
              linkLabel: r.ctaLabel,
              external: Boolean(r.ctaHref?.startsWith('http')),
            }))}
          />
        </>
      )}
    </section>
  );
}
