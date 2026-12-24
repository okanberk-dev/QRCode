'use client';

/**
 * "Google işletme sağlığı" card of the Google İşletme Profili page.
 *
 * - Reads the Places profile from the 10-minute in-memory copy, else through
 *   `fetchPlacesProfile` (single flight shared with the profile section below,
 *   so the page makes ONE billed Details call) and sends only booleans, counts and the status enum
 *   to `POST /api/restaurants/[id]/google/health`. Nothing is stored.
 * - Shows the 0–100 score, three pillars and up to five recommendations.
 * - "AI ile analiz et" runs only on click (CLAUDE.md §15) and only with the
 *   AI analytics module; otherwise `PlanLockedNotice` explains the plan.
 *   The analysis lives in this component's state and is gone on reload.
 */

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUpRight,
  Check,
  ExternalLink,
  HeartPulse,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { ProgressBar } from '@/components/ui';
import { PanoNumber } from '@/components/panel/pano/PanoNumber';
import PlanLockedNotice from '@/components/dashboard/plan/PlanLockedNotice';
import ModuleTrialNote from '@/components/dashboard/plan/ModuleTrialNote';
import { resolveRestaurantPlaceId } from '@/lib/google-places';
import {
  placesFactsFromProfile,
  type HealthActionPriority,
  type HealthAnalysis,
  type HealthPillars,
  type HealthRecommendation,
  type PlacesHealthFacts,
} from '@/lib/google-health';
import type { RecommendationSeverity } from '@/lib/reputation/health-score';
import { GoogleHealthSkeleton } from './GoogleReviewsSkeleton';
import {
  fetchPlacesProfile,
  readJson,
  readProfileMemory,
  type PlacesPickerRestaurant,
  type ProfileFetchResult,
  type UiLocale,
} from './places-client';

interface HealthResponse {
  score: number;
  label: string;
  breakdown: HealthPillars;
  recommendations: HealthRecommendation[];
  ai: HealthAnalysis | null;
  aiLocked: boolean;
  aiNotice: 'rate_limited' | 'unavailable' | null;
  inputs: { places: boolean; googleReviews: boolean; qrRatings: number };
}

type Phase =
  | { kind: 'loading' }
  | { kind: 'unlinked'; notFound: boolean }
  | { kind: 'error' }
  | { kind: 'ready'; data: HealthResponse; places: PlacesHealthFacts | null };

const COPY = {
  tr: {
    title: 'Google işletme sağlığı',
    sub: 'Google profiliniz, yorumlara yanıtlarınız ve aldığınız puanlar birlikte değerlendirilir.',
    outOf: '/100',
    pillars: {
      profile: { label: 'Profil', hint: 'Google’daki bilgiler ve fotoğraflar' },
      responsiveness: { label: 'Yanıt', hint: '1–3★ geri bildirim ve Google yorumları' },
      reputation: { label: 'İtibar', hint: 'Google ve QR puanları' },
    },
    profileUnknown: 'Google profili şu an okunamadı',
    attribution: 'Profil ve Google puanı bilgileri: Google Maps',
    recsTitle: 'Önerilen adımlar',
    recsEmpty: 'Şu an öne çıkan bir eksik yok. Profilinizi ve yorumlarınızı düzenli kontrol etmeye devam edin.',
    severity: { critical: 'Önemli', warn: 'Uyarı', tip: 'Öneri' } as Record<RecommendationSeverity, string>,
    newTab: '(yeni sekmede açılır)',
    unlinkedTitle: 'Önce Google’daki işletmenizi seçin',
    unlinkedBody: 'Sağlık puanı, Google profiliniz seçildikten sonra hesaplanır.',
    notFoundBody: 'Kayıtlı Google profiliniz artık bulunamıyor. Aşağıdan işletmenizi yeniden seçin.',
    pick: 'İşletmenizi seçin',
    error: 'Sağlık puanı şu an hesaplanamadı.',
    retry: 'Tekrar dene',
    aiTitle: 'AI analizi',
    rulesTitle: 'Analiz',
    aiIntro:
      'Puanınızı ve önerileri yapay zekâ ile yorumlatın. Yalnız sayılar ve profildeki eksikler gönderilir; yorum metinleri gönderilmez.',
    aiButton: 'AI ile analiz et',
    aiAgain: 'Yeniden analiz et',
    aiRunning: 'Analiz ediliyor',
    aiError: 'Analiz yapılamadı. Biraz sonra tekrar deneyin.',
    aiRulesNote: 'Yapay zekâ şu an kullanılamadığı için kurallara dayalı analiz gösteriliyor.',
    aiRateNote:
      'Kısa sürede çok fazla analiz istendi; kurallara dayalı analiz gösteriliyor. Birkaç dakika sonra tekrar deneyebilirsiniz.',
    strengths: 'Güçlü yanlar',
    risks: 'Riskler',
    actions: 'Öncelikli adımlar',
    priority: { high: 'Yüksek', medium: 'Orta', low: 'Düşük' } as Record<HealthActionPriority, string>,
    notSaved: 'Analiz kaydedilmez; sayfayı yenilediğinizde kaybolur.',
  },
  en: {
    title: 'Google business health',
    sub: 'Your Google profile, your replies to reviews and the ratings you get, looked at together.',
    outOf: '/100',
    pillars: {
      profile: { label: 'Profile', hint: 'Details and photos on Google' },
      responsiveness: { label: 'Replies', hint: '1–3★ feedback and Google reviews' },
      reputation: { label: 'Reputation', hint: 'Google and QR ratings' },
    },
    profileUnknown: "Your Google profile couldn't be read right now",
    attribution: 'Profile and Google rating details: Google Maps',
    recsTitle: 'Suggested steps',
    recsEmpty: 'Nothing stands out right now. Keep checking your profile and reviews regularly.',
    severity: { critical: 'Important', warn: 'Warning', tip: 'Tip' } as Record<RecommendationSeverity, string>,
    newTab: '(opens in a new tab)',
    unlinkedTitle: 'Pick your business on Google first',
    unlinkedBody: 'The health score is calculated once your Google profile is selected.',
    notFoundBody: "Your saved Google profile can't be found anymore. Pick your business again below.",
    pick: 'Pick your business',
    error: "The health score couldn't be calculated right now.",
    retry: 'Try again',
    aiTitle: 'AI analysis',
    rulesTitle: 'Analysis',
    aiIntro: 'Have AI interpret your score and suggestions. Only numbers and what is missing on your profile are sent; review text is never sent.',
    aiButton: 'Analyse with AI',
    aiAgain: 'Analyse again',
    aiRunning: 'Analysing',
    aiError: "The analysis couldn't be run. Please try again shortly.",
    aiRulesNote: "AI isn't available right now, so a rule-based analysis is shown.",
    aiRateNote: 'Too many analyses in a short time, so a rule-based analysis is shown. You can try again in a few minutes.',
    strengths: 'Strengths',
    risks: 'Risks',
    actions: 'Priority steps',
    priority: { high: 'High', medium: 'Medium', low: 'Low' } as Record<HealthActionPriority, string>,
    notSaved: "The analysis isn't saved; it is gone when you reload the page.",
  },
} as const;

/** Soft band pill of the score label (the number itself stays ink). */
function bandClass(score: number): string {
  if (score >= 85) return 'bg-pn-positive-soft text-pn-positive';
  if (score >= 70) return 'bg-pn-accent-soft text-pn-ink';
  if (score >= 50) return 'bg-pn-warn-soft text-pn-warn';
  return 'bg-pn-negative-soft text-pn-negative';
}

const SEVERITY_CLASS: Record<RecommendationSeverity, string> = {
  critical: 'bg-pn-negative-soft text-pn-negative',
  warn: 'bg-pn-warn-soft text-pn-warn',
  tip: 'bg-white text-pn-muted',
};

const PRIORITY_CLASS: Record<HealthActionPriority, string> = {
  high: 'bg-pn-negative-soft text-pn-negative',
  medium: 'bg-pn-warn-soft text-pn-warn',
  low: 'bg-pn-canvas text-pn-muted',
};

async function postHealth(
  restaurantId: string,
  locale: UiLocale,
  body: { ai?: boolean; places: PlacesHealthFacts | null },
): Promise<HealthResponse | null> {
  try {
    const res = await fetch(
      `/api/restaurants/${encodeURIComponent(restaurantId)}/google/health?locale=${locale}`,
      {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      },
    );
    if (!res.ok) return null;
    const json = await readJson(res);
    if (!json || typeof json !== 'object' || typeof (json as HealthResponse).score !== 'number') return null;
    return json as HealthResponse;
  } catch {
    return null;
  }
}

function CardHeader({ titleId, copy }: { titleId: string; copy: (typeof COPY)['tr' | 'en'] }) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span
        aria-hidden="true"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-pn-canvas text-pn-ink"
      >
        <HeartPulse size={18} />
      </span>
      <div className="min-w-0 pt-0.5">
        <h2 id={titleId} className="pn-card-title text-pn-ink">
          {copy.title}
        </h2>
        <p className="mt-1 text-[13px] leading-[1.5] text-pn-muted">{copy.sub}</p>
      </div>
    </div>
  );
}

function RecommendationCta({ rec, copy }: { rec: HealthRecommendation; copy: (typeof COPY)['tr' | 'en'] }) {
  if (!rec.ctaLabel || !rec.ctaHref) return null;
  const cls = 'bz-btn min-h-11 shrink-0 self-start bg-white sm:self-center';
  if (rec.external) {
    return (
      <a href={rec.ctaHref} target="_blank" rel="noopener noreferrer" className={cls}>
        {rec.ctaLabel}
        <ExternalLink size={13} aria-hidden="true" />
        <span className="sr-only"> {copy.newTab}</span>
      </a>
    );
  }
  return (
    <Link href={rec.ctaHref} className={cls}>
      {rec.ctaLabel}
      <ArrowUpRight size={14} aria-hidden="true" />
    </Link>
  );
}

function AnalysisBlock({
  analysis,
  notice,
  copy,
  locale,
}: {
  analysis: HealthAnalysis;
  notice: HealthResponse['aiNotice'];
  copy: (typeof COPY)['tr' | 'en'];
  locale: UiLocale;
}) {
  const noteText = analysis.source === 'rules' ? (notice === 'rate_limited' ? copy.aiRateNote : copy.aiRulesNote) : null;
  return (
    <div className="space-y-4" aria-live="polite">
      {noteText && (
        <p className="rounded-[16px] bg-pn-canvas px-4 py-3 text-[13px] leading-[1.55] text-pn-muted">{noteText}</p>
      )}
      <p className="text-[14px] leading-[1.6] text-pn-ink">{analysis.summary}</p>

      {(analysis.strengths.length > 0 || analysis.risks.length > 0) && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {analysis.strengths.length > 0 && (
            <div className="rounded-[16px] bg-pn-canvas p-4">
              <h4 className="text-[13px] font-medium text-pn-ink">{copy.strengths}</h4>
              <ul className="mt-2 space-y-2">
                {analysis.strengths.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-[13px] leading-[1.5] text-pn-ink">
                    <Check size={14} aria-hidden="true" className="mt-[3px] shrink-0 text-pn-positive" />
                    <span className="min-w-0 break-words">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {analysis.risks.length > 0 && (
            <div className="rounded-[16px] bg-pn-canvas p-4">
              <h4 className="text-[13px] font-medium text-pn-ink">{copy.risks}</h4>
              <ul className="mt-2 space-y-2">
                {analysis.risks.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-[13px] leading-[1.5] text-pn-ink">
                    <AlertTriangle size={14} aria-hidden="true" className="mt-[3px] shrink-0 text-pn-negative" />
                    <span className="min-w-0 break-words">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div>
        <h4 className="text-[13px] font-medium text-pn-ink">{copy.actions}</h4>
        <ol className="mt-2 space-y-2">
          {analysis.actions.map((action, index) => (
            <li key={`${index}-${action.title}`} className="pn-row items-start">
              <span className="pn-row-icon h-8 w-8 text-[12px]" aria-hidden="true">
                {(index + 1).toLocaleString(locale === 'en' ? 'en-US' : 'tr-TR')}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="min-w-0 break-words text-[14px] font-medium leading-[1.4] text-pn-ink">{action.title}</p>
                  <span
                    className={`inline-flex h-6 items-center rounded-full px-2 text-[12px] font-medium ${PRIORITY_CLASS[action.priority]}`}
                  >
                    {copy.priority[action.priority]}
                  </span>
                </div>
                <p className="mt-1 break-words text-[13px] leading-[1.5] text-pn-muted">{action.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <p className="text-[12px] leading-[1.5] text-pn-muted">{copy.notSaved}</p>
    </div>
  );
}

export interface GoogleHealthCardProps {
  restaurant: PlacesPickerRestaurant;
  locale: UiLocale;
  /** Anchor of the profile section below (the picker lives there). */
  pickerAnchorId: string;
}

export function GoogleHealthCard({ restaurant, locale, pickerAnchorId }: GoogleHealthCardProps) {
  const copy = COPY[locale === 'en' ? 'en' : 'tr'];
  const titleId = useId();
  const placeId = resolveRestaurantPlaceId(restaurant);

  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [analysis, setAnalysis] = useState<{ result: HealthAnalysis; notice: HealthResponse['aiNotice'] } | null>(null);
  const [aiRunning, setAiRunning] = useState(false);
  const [aiError, setAiError] = useState(false);
  const aiRequestRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    // A new listing (or a retry) drops the previous analysis and ignores an
    // AI answer still on its way for the old one.
    aiRequestRef.current += 1;
    setAiRunning(false);
    setAnalysis(null);
    setAiError(false);
    if (!placeId) {
      setPhase({ kind: 'unlinked', notFound: false });
      return;
    }
    setPhase({ kind: 'loading' });
    void (async () => {
      // The 10-minute in-memory copy first: a remount (business switch, page
      // reopened in the same tab) must not make a new billed Details call.
      const memory = readProfileMemory(restaurant.id, placeId);
      const result: ProfileFetchResult = memory
        ? { kind: 'response', response: memory }
        : await fetchPlacesProfile(restaurant.id, placeId);
      if (cancelled) return;
      let places: PlacesHealthFacts | null = null;
      if (result.kind === 'response') {
        const response = result.response;
        if (response.state === 'not_found' || response.state === 'not_linked') {
          setPhase({ kind: 'unlinked', notFound: response.state === 'not_found' });
          return;
        }
        // `unavailable` / `error`: the score is still calculated, without the
        // profile pillar (the section below explains the Google problem).
        if (response.state === 'ok' && response.profile) places = placesFactsFromProfile(response.profile);
      }
      const data = await postHealth(restaurant.id, locale, { places });
      if (cancelled) return;
      setPhase(data ? { kind: 'ready', data, places } : { kind: 'error' });
    })();
    return () => {
      cancelled = true;
    };
  }, [restaurant.id, placeId, locale, reloadKey]);

  const runAi = useCallback(async () => {
    if (phase.kind !== 'ready' || aiRunning) return;
    const requestId = aiRequestRef.current + 1;
    aiRequestRef.current = requestId;
    setAiRunning(true);
    setAiError(false);
    const data = await postHealth(restaurant.id, locale, { ai: true, places: phase.places });
    if (aiRequestRef.current !== requestId) return;
    setAiRunning(false);
    if (!data) {
      setAiError(true);
      return;
    }
    setPhase({ kind: 'ready', data, places: phase.places });
    if (data.ai) setAnalysis({ result: data.ai, notice: data.aiNotice });
    else if (!data.aiLocked) setAiError(true);
  }, [phase, aiRunning, restaurant.id, locale]);

  if (phase.kind === 'loading') {
    // Same flat boxes as the route's loading shell (no shift when it swaps in).
    return (
      <div aria-busy="true">
        <span className="sr-only">{copy.title}</span>
        <GoogleHealthSkeleton />
      </div>
    );
  }

  if (phase.kind === 'unlinked') {
    return (
      <section aria-labelledby={titleId} className="bz-card space-y-4 p-5 sm:p-6">
        <CardHeader titleId={titleId} copy={copy} />
        <div className="flex flex-col gap-3 rounded-[16px] bg-pn-canvas p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-[14px] font-medium text-pn-ink">{copy.unlinkedTitle}</p>
            <p className="mt-1 text-[13px] leading-[1.5] text-pn-muted">
              {phase.notFound ? copy.notFoundBody : copy.unlinkedBody}
            </p>
          </div>
          <a href={`#${pickerAnchorId}`} className="bz-btn min-h-11 shrink-0 self-start bg-white sm:self-center">
            {copy.pick}
            <ArrowDown size={14} aria-hidden="true" />
          </a>
        </div>
      </section>
    );
  }

  if (phase.kind === 'error') {
    return (
      <section aria-labelledby={titleId} className="bz-card space-y-4 p-5 sm:p-6">
        <CardHeader titleId={titleId} copy={copy} />
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-[16px] bg-pn-canvas p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-[14px] text-pn-ink">{copy.error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((n) => n + 1)}
            className="bz-btn min-h-11 shrink-0 self-start bg-white sm:self-center"
          >
            <RefreshCw size={14} aria-hidden="true" />
            {copy.retry}
          </button>
        </div>
      </section>
    );
  }

  const { data } = phase;
  const pillarKeys: Array<keyof HealthPillars> = ['profile', 'responsiveness', 'reputation'];
  const scoreText = data.score.toLocaleString(locale === 'en' ? 'en-US' : 'tr-TR');

  return (
    <section aria-labelledby={titleId} className="bz-card space-y-6 p-5 sm:p-6">
      <CardHeader titleId={titleId} copy={copy} />

      {/* Score */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
          <p className="flex items-baseline gap-1 text-pn-ink">
            <PanoNumber value={scoreText} locale={locale} className="text-[44px] leading-none sm:text-[52px]" />
            <span className="text-[16px] font-medium text-pn-muted">
              {copy.outOf}
            </span>
          </p>
          <span
            className={`mb-1 inline-flex h-7 items-center rounded-full px-3 text-[13px] font-medium ${bandClass(data.score)}`}
          >
            {data.label}
          </span>
        </div>
        <ProgressBar value={data.score} ariaLabel={copy.title} />
      </div>

      {/* Pillars */}
      <div>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {pillarKeys.map((key) => {
            const value = data.breakdown[key];
            const meta = copy.pillars[key];
            return (
              <li key={key} className="rounded-[16px] bg-pn-canvas p-4">
                <p className="text-[13px] text-pn-muted">{meta.label}</p>
                <p className="mt-1 flex items-baseline gap-1 text-pn-ink">
                  {value === null ? (
                    <span className="text-[24px] font-medium leading-none text-pn-muted">—</span>
                  ) : (
                    <>
                      <PanoNumber value={String(value)} locale={locale} className="text-[24px] leading-none" />
                      <span className="text-[13px] text-pn-muted">{copy.outOf}</span>
                    </>
                  )}
                </p>
                <p className="mt-1.5 text-[12px] leading-[1.45] text-pn-muted">
                  {value === null ? copy.profileUnknown : meta.hint}
                </p>
              </li>
            );
          })}
        </ul>
        {data.inputs.places && <p className="mt-2 text-[12px] leading-[1.5] text-pn-muted">{copy.attribution}</p>}
      </div>

      {/* Recommendations */}
      <div>
        <h3 className="text-[15px] font-medium text-pn-ink">{copy.recsTitle}</h3>
        {data.recommendations.length === 0 ? (
          <p className="mt-2 rounded-[16px] bg-pn-canvas px-4 py-3 text-[13px] leading-[1.55] text-pn-muted">
            {copy.recsEmpty}
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {data.recommendations.map((rec) => (
              <li key={rec.id} className="pn-row flex-col items-stretch gap-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span
                      className={`inline-flex h-6 items-center rounded-full px-2 text-[12px] font-medium ${SEVERITY_CLASS[rec.severity]}`}
                    >
                      {copy.severity[rec.severity]}
                    </span>
                    <p className="min-w-0 break-words text-[14px] font-medium leading-[1.4] text-pn-ink">{rec.title}</p>
                  </div>
                  <p className="mt-1 break-words text-[13px] leading-[1.5] text-pn-muted">{rec.body}</p>
                </div>
                <RecommendationCta rec={rec} copy={copy} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* AI analysis */}
      <div className="border-t border-pn-line pt-5">
        {/* During the trial: AI analytics is paid afterwards and how to keep it. */}
        {!data.aiLocked && <ModuleTrialNote module="aiAnalytics" locale={locale === 'en' ? 'en' : 'tr'} className="mb-4" />}
        {data.aiLocked ? (
          // `showForViewers`: a read-only viewer still gets one line instead
          // of an empty strip under the divider.
          <PlanLockedNotice module="aiAnalytics" locale={locale === 'en' ? 'en' : 'tr'} variant="inline" showForViewers />
        ) : analysis ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-pn-accent text-pn-olive"
                >
                  <Sparkles size={15} />
                </span>
                <h3 className="text-[15px] font-medium text-pn-ink">
                  {analysis.result.source === 'ai' ? copy.aiTitle : copy.rulesTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={runAi}
                disabled={aiRunning}
                aria-busy={aiRunning}
                className="bz-btn min-h-11"
              >
                {aiRunning ? (
                  <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw size={14} aria-hidden="true" />
                )}
                {aiRunning ? copy.aiRunning : copy.aiAgain}
              </button>
            </div>
            {aiError && <p className="text-[13px] text-pn-negative">{copy.aiError}</p>}
            <AnalysisBlock analysis={analysis.result} notice={analysis.notice} copy={copy} locale={locale} />
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span
                aria-hidden="true"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pn-accent text-pn-olive"
              >
                <Sparkles size={15} />
              </span>
              <p className="min-w-0 text-[13px] leading-[1.55] text-pn-muted">{copy.aiIntro}</p>
            </div>
            <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
              <button
                type="button"
                onClick={runAi}
                disabled={aiRunning}
                aria-busy={aiRunning}
                className="bz-btn-primary min-h-11"
              >
                {aiRunning ? (
                  <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles size={14} aria-hidden="true" />
                )}
                {aiRunning ? copy.aiRunning : copy.aiButton}
              </button>
              {aiError && (
                <p role="alert" className="text-[13px] text-pn-negative">
                  {copy.aiError}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
