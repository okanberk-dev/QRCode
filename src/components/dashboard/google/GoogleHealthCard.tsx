'use client';

/**
 * "Google işletme sağlığı" card of the Google İşletme Profili page.
 *
 * - Reads the Places profile from the 10-minute in-memory copy, else through
 *   `fetchPlacesProfile` (single flight shared with the profile section below,
 *   so the page makes ONE billed Details call) and sends only booleans, counts and the status enum
 *   to `POST /api/restaurants/[id]/google/health`. Nothing is stored.
 * - Shows the 0–100 score with the three most useful fixes beside it and
 *   what the score is made of.
 * - "AI ile analiz et" runs only on click (CLAUDE.md §15) and only with the
 *   AI analytics module; otherwise `PlanLockedNotice` explains the plan.
 *   The analysis lives in this component's state and is gone on reload.
 */

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import PlanLockedNotice from '@/components/dashboard/plan/PlanLockedNotice';
import { resolveRestaurantPlaceId } from '@/lib/google-places';
import {
  placesFactsFromProfile,
  type HealthAnalysis,
  type HealthPillars,
  type HealthRecommendation,
  type PlacesHealthFacts,
} from '@/lib/google-health';
import { HealthFixes, HealthPillarList, HealthScore } from './HealthParts';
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
    pillars: {
      profile: { label: 'Profil', hint: 'Google’daki bilgiler ve fotoğraflar' },
      responsiveness: { label: 'Yanıt', hint: 'Düşük puanlara ve Google yorumlarına yanıt' },
      reputation: { label: 'İtibar', hint: 'Google ve QR puanlarınız' },
    },
    profileUnknown: 'Google profili şu an okunamadı',
    attribution: 'Profil bilgileri ve Google puanı: Google Maps',
    recsTitle: 'Neyi düzeltmeli',
    recsEmpty: 'Şu an düzeltilecek bir eksik yok.',
    unlinkedBody: 'Aşağıdan Google’daki işletmenizi seçince puanınız hesaplanır.',
    notFoundBody: 'Kayıtlı Google profiliniz artık bulunamıyor. Aşağıdan işletmenizi yeniden seçin.',
    pick: 'İşletmenizi seçin',
    error: 'Sağlık puanı şu an hesaplanamadı.',
    retry: 'Yeniden dene',
    aiTitle: 'AI analizi',
    rulesTitle: 'Analiz',
    aiIntro:
      'Yalnız sayılar ve profildeki eksikler gönderilir, yorum metinleri gönderilmez.',
    aiButton: 'AI ile analiz et',
    aiAgain: 'Yeniden analiz et',
    aiRunning: 'Analiz ediliyor',
    aiError: 'Analiz yapılamadı. Biraz sonra yeniden deneyin.',
    aiRulesNote: 'AI şu an kullanılamıyor; bu analiz sabit kurallarla yazıldı.',
    aiRateNote:
      'Kısa sürede çok analiz istendi; bu analiz sabit kurallarla yazıldı. Birkaç dakika sonra yeniden deneyin.',
    strengths: 'Güçlü yanlar',
    risks: 'Riskler',
    actions: 'Öncelikli adımlar',
        notSaved: 'Analiz kaydedilmez, sayfa yenilenince kaybolur.',
  },
  en: {
    title: 'Google business health',
    pillars: {
      profile: { label: 'Profile', hint: 'Details and photos on Google' },
      responsiveness: { label: 'Replies', hint: 'Answers to low ratings and Google reviews' },
      reputation: { label: 'Reputation', hint: 'Your Google and QR ratings' },
    },
    profileUnknown: "Your Google profile couldn't be read right now",
    attribution: 'Profile details and Google rating: Google Maps',
    recsTitle: 'What to fix',
    recsEmpty: 'Nothing to fix right now.',
    unlinkedBody: 'Pick your business on Google below and your score is calculated.',
    notFoundBody: "Your saved Google profile can't be found anymore. Pick your business again below.",
    pick: 'Pick your business',
    error: "The health score couldn't be calculated right now.",
    retry: 'Try again',
    aiTitle: 'AI analysis',
    rulesTitle: 'Analysis',
    aiIntro: 'Only numbers and what is missing on your profile are sent, never review text.',
    aiButton: 'Analyse with AI',
    aiAgain: 'Analyse again',
    aiRunning: 'Analysing',
    aiError: "The analysis couldn't be run. Please try again shortly.",
    aiRulesNote: "AI isn't available right now; this analysis follows fixed rules.",
    aiRateNote: 'Too many analyses in a short time; this one follows fixed rules. Try again in a few minutes.',
    strengths: 'Strengths',
    risks: 'Risks',
    actions: 'Priority steps',
        notSaved: "The analysis isn't saved; it is gone when you reload the page.",
  },
} as const;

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

function AnalysisBlock({
  analysis,
  notice,
  copy,
}: {
  analysis: HealthAnalysis;
  notice: HealthResponse['aiNotice'];
  copy: (typeof COPY)['tr' | 'en'];
}) {
  const noteText = analysis.source === 'rules' ? (notice === 'rate_limited' ? copy.aiRateNote : copy.aiRulesNote) : null;
  const lists = [
    { id: 'strengths', title: copy.strengths, items: analysis.strengths },
    { id: 'risks', title: copy.risks, items: analysis.risks },
  ].filter((l) => l.items.length > 0);
  return (
    <div className="mt-2 space-y-5" aria-live="polite">
      <p className="max-w-[75ch] text-[15px] leading-[1.6] text-pn-ink">{analysis.summary}</p>
      {lists.length > 0 && (
        <div className="grid gap-5 sm:grid-cols-2">
          {lists.map((l) => (
            <div key={l.id}>
              <h4 className="text-[14px] text-pn-muted">{l.title}</h4>
              <ul className="mt-1 space-y-1.5 text-[14px] leading-[1.5] text-pn-ink">
                {l.items.map((item) => (
                  <li key={item} className="break-words">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      <div>
        <h4 className="text-[14px] text-pn-muted">{copy.actions}</h4>
        <ol className="pn-list">
          {analysis.actions.map((action, index) => (
            <li key={`${index}-${action.title}`} className="py-3">
              <p className="break-words text-[15px] font-medium leading-[1.4] text-pn-ink">{action.title}</p>
              <p className="mt-0.5 max-w-[75ch] break-words text-[14px] leading-[1.5] text-pn-muted">{action.body}</p>
            </li>
          ))}
        </ol>
      </div>
      <p className="text-[13px] leading-[1.5] text-pn-muted">{[noteText, copy.notSaved].filter(Boolean).join(' ')}</p>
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

  const title = (
    <h2 id={titleId} className="pn-card-title text-pn-ink">
      {copy.title}
    </h2>
  );

  if (phase.kind === 'unlinked') {
    return (
      <section aria-labelledby={titleId} className="bz-card p-5 sm:p-6">
        {title}
        <p className="mt-1.5 max-w-[68ch] text-[14px] leading-[1.55] text-pn-muted">
          {phase.notFound ? copy.notFoundBody : copy.unlinkedBody}
        </p>
        <a href={`#${pickerAnchorId}`} className="bz-btn mt-4">
          {copy.pick}
        </a>
      </section>
    );
  }

  if (phase.kind === 'error') {
    return (
      <section aria-labelledby={titleId} className="bz-card p-5 sm:p-6">
        {title}
        <p role="alert" className="mt-1.5 text-[14px] text-pn-ink">
          {copy.error}
        </p>
        <button type="button" onClick={() => setReloadKey((n) => n + 1)} className="bz-btn mt-4">
          {copy.retry}
        </button>
      </section>
    );
  }

  const { data } = phase;
  const lang = locale === 'en' ? 'en' : 'tr';
  const pillarKeys: Array<keyof HealthPillars> = ['profile', 'responsiveness', 'reputation'];
  const textButton =
    'inline-flex min-h-11 shrink-0 items-center text-[14px] text-pn-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-ink disabled:text-pn-muted';

  return (
    <section aria-labelledby={titleId} className="bz-card p-5 sm:p-6">
      {/* Score and what to fix side by side; on phones the fixes come right
          under the score, what it is made of after them. */}
      <div className="grid gap-x-12 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        <div>
          {title}
          <div className="mt-3">
            <HealthScore score={data.score} label={data.label} locale={lang} />
          </div>
        </div>

        <div className="max-lg:mt-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <h3 className="text-[15px] font-medium text-pn-ink">{copy.recsTitle}</h3>
          {data.recommendations.length === 0 ? (
            <p className="mt-1.5 text-[14px] text-pn-muted">{copy.recsEmpty}</p>
          ) : (
            <HealthFixes
              locale={lang}
              fixes={data.recommendations.map((rec) => ({
                id: rec.id,
                title: rec.title,
                body: rec.body,
                severity: rec.severity,
                href: rec.ctaHref,
                linkLabel: rec.ctaLabel,
                external: rec.external,
              }))}
            />
          )}
        </div>

        <div className="max-lg:mt-4 max-lg:border-t max-lg:border-pn-line max-lg:pt-1 lg:mt-3">
          <HealthPillarList
            items={pillarKeys.map((key) => ({
              id: key,
              label: copy.pillars[key].label,
              hint: data.breakdown[key] === null ? copy.profileUnknown : copy.pillars[key].hint,
              value: data.breakdown[key],
            }))}
          />
          {data.inputs.places && <p className="text-[13px] leading-[1.5] text-pn-muted">{copy.attribution}</p>}
        </div>
      </div>

      {/* AI analysis: only on request (§15). */}
      <div className="mt-4 border-t border-pn-line pt-2">
        {data.aiLocked ? (
          // `showForViewers`: a read-only viewer still gets one line instead
          // of an empty strip under the divider.
          <PlanLockedNotice module="aiAnalytics" locale={lang} variant="inline" showForViewers className="mt-3" />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-4">
              {analysis && (
                <h3 className="mr-auto text-[15px] font-medium text-pn-ink">
                  {analysis.result.source === 'ai' ? copy.aiTitle : copy.rulesTitle}
                </h3>
              )}
              <button
                type="button"
                onClick={runAi}
                disabled={aiRunning}
                aria-busy={aiRunning || undefined}
                className={textButton}
              >
                {aiRunning ? copy.aiRunning : analysis ? copy.aiAgain : copy.aiButton}
              </button>
              {!analysis && <p className="text-[13px] leading-[1.5] text-pn-muted">{copy.aiIntro}</p>}
            </div>
            {aiError && (
              <p role="alert" className="text-[14px] text-pn-negative">
                {copy.aiError}
              </p>
            )}
            {analysis && <AnalysisBlock analysis={analysis.result} notice={analysis.notice} copy={copy} />}
          </>
        )}
      </div>
    </section>
  );
}
