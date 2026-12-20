'use client';

import { useState } from 'react';
import { AlertTriangle, ArrowUpRight, Loader2, MapPin, RefreshCw, Star, Users } from 'lucide-react';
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
    if (failed) return tr ? 'Karşılaştırma yapılamadı. Tekrar deneyin.' : 'The comparison could not be made. Please try again.';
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
      return tr ? 'Bugünkü Google sorgu hakkı doldu. Yarın tekrar deneyin.' : 'Today’s Google lookups are used up. Try again tomorrow.';
    }
    const wait = body?.error?.retryAfterSeconds;
    if (wait) {
      const minutes = Math.max(1, Math.ceil(wait / 60));
      return tr ? `Birkaç kez denendi. ${minutes} dakika sonra tekrar deneyin.` : `Tried several times. Try again in ${minutes} min.`;
    }
    return tr ? 'Google şu an yanıt vermedi. Biraz sonra tekrar deneyin.' : 'Google did not answer. Try again shortly.';
  })();

  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby="google-competitors-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 id="google-competitors-title" className="pn-card-title text-pn-ink">
            {tr ? 'Yakındaki işletmeler' : 'Nearby businesses'}
          </h2>
          <p className="mt-1 text-[13px] leading-[1.55] text-[#737373]">
            {tr
              ? '1,5 km içindeki aynı türden popüler işletmelerin Google puanı ve yorum sayısı. Bilgi canlı alınır, kaydedilmez.'
              : 'Google rating and review count of popular businesses of the same kind within 1.5 km. Fetched live, never stored.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void run()}
          disabled={loading}
          className="bz-btn inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 self-start sm:min-h-[36px] disabled:opacity-60"
        >
          {loading ? (
            <Loader2 size={14} className="animate-spin" />
          ) : comparison ? (
            <RefreshCw size={14} aria-hidden="true" />
          ) : (
            <Users size={14} aria-hidden="true" />
          )}
          {comparison ? (tr ? 'Yenile' : 'Refresh') : tr ? 'Karşılaştır' : 'Compare'}
        </button>
      </div>

      {problem && (
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-pn-canvas px-4 py-3 text-[13px] leading-[1.55] text-[#525252]" role="status">
          <AlertTriangle size={15} className="mt-[2px] shrink-0 text-[#B45309]" aria-hidden="true" />
          <span>{problem}</span>
        </div>
      )}

      {comparison && (
        <>
          {state === 'none' ? (
            <p className="mt-4 rounded-2xl bg-pn-canvas px-4 py-3 text-[13px] text-[#525252]">
              {tr ? '1,5 km içinde aynı türden işletme bulunamadı.' : 'No business of the same kind within 1.5 km.'}
            </p>
          ) : (
            <ul className="mt-4 space-y-1.5">
              {summaryLines(comparison, locale).map((line) => (
                <li key={line} className="text-[13.5px] leading-[1.55] text-pn-ink">
                  {line}
                </li>
              ))}
            </ul>
          )}

          <ul className="mt-4 flex flex-col gap-2">
            <li className="pn-row bg-pn-accent-soft">
              <span className="pn-row-icon" aria-hidden="true">
                <MapPin size={17} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14.5px] font-medium text-pn-ink">
                  {comparison.self.name || (tr ? 'İşletmeniz' : 'Your business')}
                </p>
                <p className="text-[12.5px] text-[#525252]">{tr ? 'Sizin işletmeniz' : 'Your business'}</p>
              </div>
              <RatingCell rating={comparison.self.rating} count={comparison.self.reviewCount} locale={locale} />
            </li>
            {comparison.places.map((p) => {
              const meta = [p.category, distanceLabel(p.distanceM, locale)].filter(Boolean).join(' · ');
              return (
                <li key={p.id} className="pn-row">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14.5px] font-medium text-pn-ink">{p.name}</p>
                    {meta && <p className="truncate text-[12.5px] text-[#737373]">{meta}</p>}
                  </div>
                  <RatingCell rating={p.rating} count={p.reviewCount} locale={locale} />
                  {p.mapsUrl && (
                    <a
                      href={p.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={tr ? `${p.name} — Google Haritalar’da aç` : `${p.name} — open in Google Maps`}
                      className="pn-arrow-btn shrink-0"
                    >
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <p className="mt-4 text-[12px] text-[#9A9A9A]">
        {tr ? 'Kaynak: ' : 'Source: '}
        <span className="font-medium text-[#5F6368]">Google Maps</span>
        {tr ? '. Popülerliğe göre ilk 5 işletme gösterilir.' : '. The 5 most popular businesses are shown.'}
      </p>
    </section>
  );
}

function RatingCell({ rating, count, locale }: { rating: number | null; count: number | null; locale: UiLocale }) {
  const tr = locale === 'tr';
  return (
    <div className="shrink-0 text-right">
      <p className="inline-flex items-center gap-1 text-[15px] font-medium tabular-nums text-pn-ink">
        <Star size={13} className="fill-current text-[#111110]" aria-hidden="true" />
        {rating === null ? '—' : formatRating(rating, locale)}
      </p>
      <p className="text-[11.5px] tabular-nums text-[#9A9A9A]">
        {count === null ? (tr ? 'yorum yok' : 'no reviews') : tr ? `${formatCount(count, locale)} yorum` : `${formatCount(count, locale)} reviews`}
      </p>
    </div>
  );
}

export default GoogleCompetitorsCard;
