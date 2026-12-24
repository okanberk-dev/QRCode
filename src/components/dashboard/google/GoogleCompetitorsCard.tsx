'use client';

import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { resolveRestaurantPlaceId } from '@/lib/google-places';
import type { CompetitorComparison, CompetitorsResponse } from '@/lib/google-competitors';
import { formatCount, formatRating, type PlacesPickerRestaurant, type UiLocale } from './places-client';

interface GoogleCompetitorsCardProps {
  restaurant: PlacesPickerRestaurant;
  locale: UiLocale;
}

/**
 * Browser memory only (§5.1.2: Places content is never stored): a result is
 * kept 10 minutes per business so switching back does not pay again.
 */
const MEMORY_TTL_MS = 10 * 60 * 1000;
const memory = new Map<string, { at: number; body: CompetitorsResponse }>();

function readMemory(key: string): CompetitorsResponse | null {
  const hit = memory.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > MEMORY_TTL_MS) {
    memory.delete(key);
    return null;
  }
  return hit.body;
}

function isResponse(value: unknown): value is CompetitorsResponse {
  return !!value && typeof value === 'object' && typeof (value as { state?: unknown }).state === 'string';
}

function distanceLabel(m: number | null, locale: UiLocale): string | null {
  if (m === null) return null;
  if (m < 1000) return locale === 'tr' ? `${Math.round(m / 10) * 10} m` : `${Math.round(m / 10) * 10} m`;
  return `${formatRating(m / 1000, locale)} km`;
}

function summaryLines(c: CompetitorComparison, locale: UiLocale): string[] {
  const tr = locale === 'tr';
  const lines: string[] = [];
  if (c.self.rating !== null && c.avgRating !== null && c.ratingDelta !== null) {
    const delta = Math.abs(c.ratingDelta);
    const rel =
      c.ratingDelta === 0
        ? tr
          ? 'ortalamayla aynı'
          : 'the same as the average'
        : c.ratingDelta > 0
          ? tr
            ? `ortalamanın ${formatRating(delta, locale)} üstünde`
            : `${formatRating(delta, locale)} above the average`
          : tr
            ? `ortalamanın ${formatRating(delta, locale)} altında`
            : `${formatRating(delta, locale)} below the average`;
    lines.push(
      tr
        ? `Google puanınız ${formatRating(c.self.rating, locale)}; yakındaki işletmelerin ortalaması ${formatRating(c.avgRating, locale)} (${rel}).`
        : `Your Google rating is ${formatRating(c.self.rating, locale)}; nearby businesses average ${formatRating(c.avgRating, locale)} (${rel}).`,
    );
  }
  if (c.ratingRank !== null) {
    lines.push(
      tr
        ? `Bu ${c.total} işletme içinde puana göre ${c.ratingRank}. sıradasınız.`
        : `By rating you are number ${c.ratingRank} of these ${c.total} businesses.`,
    );
  }
  if (c.self.reviewCount !== null && c.avgReviews !== null) {
    lines.push(
      tr
        ? `Yorum sayınız ${formatCount(c.self.reviewCount, locale)}; ortalama ${formatCount(c.avgReviews, locale)}.`
        : `You have ${formatCount(c.self.reviewCount, locale)} reviews; the average is ${formatCount(c.avgReviews, locale)}.`,
    );
  }
  return lines;
}

/**
 * "Yakındaki işletmeler" (CLAUDE.md §66): the business next to up to five
 * popular places of the same kind within 1.5 km, with their Google rating
 * and review count. Runs only when the owner presses the button (two billed
 * Google calls); shows the Google Maps attribution.
 */
export function GoogleCompetitorsCard({ restaurant, locale }: GoogleCompetitorsCardProps) {
  const tr = locale === 'tr';
  const placeId = resolveRestaurantPlaceId(restaurant);
  const memoryKey = `${restaurant.id}:${placeId ?? '-'}`;
  const [body, setBody] = useState<CompetitorsResponse | null>(() => readMemory(memoryKey));
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!placeId) return null;

  const run = async () => {
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch(`/api/restaurants/${restaurant.id}/google/places/competitors`, { method: 'POST' });
      const json: unknown = await res.json().catch(() => null);
      if (!res.ok || !isResponse(json)) throw new Error('bad response');
      if (json.state === 'ok' || json.state === 'none') memory.set(memoryKey, { at: Date.now(), body: json });
      setBody(json);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const comparison = body?.comparison ?? null;
  const state = body?.state ?? null;

  const problem = (() => {
    if (failed) return tr ? 'Karşılaştırma yapılamadı. Yeniden deneyin.' : 'The comparison could not be made. Try again.';
    if (!state || state === 'ok' || state === 'none') return null;
    if (state === 'unavailable') return tr ? 'Google karşılaştırması şu an kullanılamıyor.' : 'The Google comparison is not available right now.';
    if (state === 'not_linked') return tr ? 'Önce yukarıdan Google’daki işletmenizi seçin.' : 'First pick your business on Google above.';
    if (state === 'no_type') {
      return tr
        ? 'Google bu işletmenin türünü ya da konumunu vermedi; karşılaştırma yapılamıyor.'
        : 'Google did not return this business’s type or location, so it cannot be compared.';
    }
    const reason = body?.error?.reason;
    if (reason === 'limit_restaurant' || reason === 'limit_global') {
      return tr ? 'Bugünkü Google sorgu hakkı doldu. Yarın yeniden deneyin.' : 'Today’s Google lookups are used up. Try again tomorrow.';
    }
    const wait = body?.error?.retryAfterSeconds;
    if (wait) {
      const minutes = Math.max(1, Math.ceil(wait / 60));
      return tr ? `Birkaç kez denendi. ${minutes} dakika sonra yeniden deneyin.` : `Tried several times. Try again in ${minutes} min.`;
    }
    return tr ? 'Google şu an yanıt vermedi. Biraz sonra yeniden deneyin.' : 'Google did not answer. Try again shortly.';
  })();

  const rowCls = 'flex items-center gap-3 py-3';
  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby="google-competitors-title" aria-busy={loading || undefined}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <h2 id="google-competitors-title" className="pn-card-title text-pn-ink">
            {tr ? 'Yakındaki işletmeler' : 'Nearby businesses'}
          </h2>
          {!comparison && (
            <p className="mt-1 text-[14px] leading-[1.55] text-pn-muted">
              {tr
                ? '1,5 km içindeki aynı türden popüler işletmelerin Google puanını kendinizinkiyle karşılaştırın.'
                : 'Compare your Google rating with popular businesses of the same kind within 1.5 km.'}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => void run()}
          disabled={loading}
          aria-busy={loading || undefined}
          className="bz-btn shrink-0 self-start"
        >
          {comparison ? (tr ? 'Yenile' : 'Refresh') : tr ? 'Karşılaştır' : 'Compare'}
        </button>
      </div>

      {problem && (
        <p className="mt-3 text-[14px] leading-[1.55] text-pn-ink" role="status">
          {problem}
        </p>
      )}

      {comparison && (
        <>
          <p className="mt-2 max-w-[75ch] text-[14px] leading-[1.6] text-pn-ink">
            {state === 'none'
              ? tr
                ? '1,5 km içinde aynı türden işletme bulunamadı.'
                : 'No business of the same kind within 1.5 km.'
              : summaryLines(comparison, locale).join(' ')}
          </p>

          <ul className="pn-list mt-2">
            <li className={rowCls}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium text-pn-ink">
                  {comparison.self.name || (tr ? 'İşletmeniz' : 'Your business')}
                </span>
                <span className="block text-[13px] text-pn-muted">{tr ? 'Sizin işletmeniz' : 'Your business'}</span>
              </span>
              <RatingCell rating={comparison.self.rating} count={comparison.self.reviewCount} locale={locale} />
              <span aria-hidden="true" className="-mr-3 w-11 shrink-0" />
            </li>
            {comparison.places.map((p) => {
              const meta = [p.category, distanceLabel(p.distanceM, locale)].filter(Boolean).join(', ');
              return (
                <li key={p.id} className={rowCls}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] text-pn-ink">{p.name}</span>
                    {meta && <span className="block truncate text-[13px] text-pn-muted">{meta}</span>}
                  </span>
                  <RatingCell rating={p.rating} count={p.reviewCount} locale={locale} />
                  {p.mapsUrl ? (
                    <a
                      href={p.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={tr ? `${p.name}: Google Haritalar’da aç` : `${p.name}: open in Google Maps`}
                      className="pn-arrow-btn -mr-3"
                    >
                      <ArrowUpRight size={18} aria-hidden="true" />
                    </a>
                  ) : (
                    <span aria-hidden="true" className="-mr-3 w-11 shrink-0" />
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <p className="mt-3 text-[13px] leading-[1.5] text-pn-muted">
        {tr ? 'Kaynak: Google Maps. En popüler 5 işletme, canlı okunur, kaydedilmez.' : 'Source: Google Maps. The 5 most popular ones, read live, never stored.'}
      </p>
    </section>
  );
}

function RatingCell({ rating, count, locale }: { rating: number | null; count: number | null; locale: UiLocale }) {
  const tr = locale === 'tr';
  return (
    <span className="shrink-0 text-right">
      <span className="block text-[17px] font-medium tabular-nums leading-[1.3] text-pn-ink">
        {rating === null ? '–' : formatRating(rating, locale)}
      </span>
      <span className="block text-[13px] tabular-nums text-pn-muted">
        {count === null ? (tr ? 'yorum yok' : 'no reviews') : tr ? `${formatCount(count, locale)} yorum` : `${formatCount(count, locale)} reviews`}
      </span>
    </span>
  );
}

export default GoogleCompetitorsCard;
