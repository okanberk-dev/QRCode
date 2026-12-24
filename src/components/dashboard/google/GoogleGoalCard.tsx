'use client';

// Google puan hedefi (Google İşletme Profili sayfası, sağlık kartının altında).
// Kurallar src/lib/google-goal.ts'te. Puan ve yorum sayısı önce işletmenin kendi
// saklanan yorumlarından gelir (Business Profile), yoksa sayfanın zaten okuduğu
// Places profilinden (aynı istek paylaşılır, ek ücretli çağrı yok, saklanmaz).

import { useCallback, useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { resolveRestaurantPlaceId } from '@/lib/google-places';
import { goalOptions, planGoal, type GoalResponse, type GoogleStanding } from '@/lib/google-goal';
import { GoalSkeleton } from './GoogleReviewsSkeleton';
import {
  fetchPlacesProfile,
  formatCount,
  formatRating,
  readJson,
  readProfileMemory,
  type PlacesPickerRestaurant,
  type UiLocale,
} from './places-client';

type Loaded = GoalResponse & { standing: GoogleStanding | null; fromMaps: boolean };

const COPY = {
  tr: {
    title: 'Google puan hedefi',
    intro: 'Ulaşmak istediğiniz puanı seçin, kaç yeni yorum gerektiğini görün.',
    optionNote: 'Sayılar, yeni yorumların hepsi 5 yıldız olursa gereken en az yorumdur.',
    needed: (n: string) => `${n} yorum`,
    left: 'Kalan yol',
    leftValue: (n: string) => `en az ${n} yorum`,
    leftSub: 'Hepsi 5 yıldız olursa. Daha düşük puan gelirse artar.',
    pace: 'Bu gidişle',
    months: (n: number) => (n > 24 ? '2 yıldan uzun' : `yaklaşık ${n} ay`),
    paceSub: (n: string, avg: string) => `Son 90 günde ${n} yorum geldi, ortalaması ${avg}.`,
    away: 'yetmiyor',
    awaySub: (avg: string) => `Son 90 günde gelen yorumların ortalaması ${avg}, hedefinizin altında.`,
    sent: 'Google’a giden müşteri',
    sentSub: 'Son 30 günde QR kodunuzdan yorum sayfasını açanlar.',
    lowLink: 'Düşük puanlara bakın',
    qrLink: 'QR kodlarını açın',
    rule: 'Yorum isteyebilirsiniz; 5 yıldız istemek ya da karşılığında hediye vermek Google kurallarına aykırıdır.',
    reached: (goal: string) => `Hedefinize ulaştınız: ${goal}`,
    reachedSub: 'İsterseniz yeni bir hedef seçin.',
    top: 'Puanınız seçilebilecek en yüksek hedefte. Yeni yorumlar bu puanı korur.',
    noRating: 'Google puanınız olunca hedef seçebilirsiniz.',
    unreadable: (goal: string) => `Hedefiniz ${goal}. Google puanı şu an okunamadı, biraz sonra yeniden bakın.`,
    change: 'Hedefi değiştir',
    remove: 'Hedefi kaldır',
    cancel: 'Vazgeç',
    saveError: 'Hedef kaydedilemedi. Yeniden deneyin.',
    maps: 'Puan ve yorum sayısı: Google Maps',
  },
  en: {
    title: 'Google rating goal',
    intro: 'Pick the rating you want to reach and see how many new reviews it takes.',
    optionNote: 'The numbers are the fewest reviews needed if every new one has 5 stars.',
    needed: (n: string) => `${n} reviews`,
    left: 'Still to go',
    leftValue: (n: string) => `at least ${n} reviews`,
    leftSub: 'If all of them have 5 stars. Lower ratings raise the number.',
    pace: 'At this pace',
    months: (n: number) => (n > 24 ? 'over 2 years' : n === 1 ? 'about 1 month' : `about ${n} months`),
    paceSub: (n: string, avg: string) => `${n} reviews came in over the last 90 days, ${avg} on average.`,
    away: 'not enough',
    awaySub: (avg: string) => `Reviews of the last 90 days average ${avg}, below your goal.`,
    sent: 'Customers sent to Google',
    sentSub: 'Opened your review page from a QR code in the last 30 days.',
    lowLink: 'See the low ratings',
    qrLink: 'Open the QR codes',
    rule: 'You may ask for a review; asking for 5 stars or giving something in return is against Google’s rules.',
    reached: (goal: string) => `You reached your goal: ${goal}`,
    reachedSub: 'Pick a new goal if you like.',
    top: 'Your rating is at the highest goal there is. New reviews keep it there.',
    noRating: 'You can pick a goal once you have a Google rating.',
    unreadable: (goal: string) => `Your goal is ${goal}. The Google rating could not be read right now; look again in a while.`,
    change: 'Change goal',
    remove: 'Remove goal',
    cancel: 'Cancel',
    saveError: 'The goal was not saved. Try again.',
    maps: 'Rating and review count: Google Maps',
  },
} as const;

async function load(restaurant: PlacesPickerRestaurant, placeId: string | null): Promise<Loaded | null> {
  try {
    const res = await fetch(`/api/restaurants/${encodeURIComponent(restaurant.id)}/google/goal`, { cache: 'no-store' });
    if (!res.ok) return null;
    const body = (await readJson(res)) as GoalResponse | null;
    if (!body || typeof body !== 'object') return null;
    if (body.stored) return { ...body, standing: body.stored, fromMaps: false };
    if (!placeId) return { ...body, standing: null, fromMaps: false };
    const memory = readProfileMemory(restaurant.id, placeId);
    const result = memory ? { kind: 'response' as const, response: memory } : await fetchPlacesProfile(restaurant.id, placeId);
    const profile = result.kind === 'response' && result.response.state === 'ok' ? result.response.profile : null;
    const standing =
      profile?.rating && profile.ratingCount ? { average: profile.rating, count: profile.ratingCount } : null;
    return { ...body, standing, fromMaps: standing !== null };
  } catch {
    return null;
  }
}

function Row({ label, value, sub, link }: { label: string; value: string; sub: string; link?: { href: string; label: string } }) {
  return (
    <li className="flex items-start justify-between gap-4 py-3">
      <span className="min-w-0">
        <span className="block text-[15px] text-pn-ink">{label}</span>
        <span className="block text-[13px] leading-[1.5] text-pn-muted">{sub}</span>
        {link && (
          <Link
            href={link.href}
            prefetch={false}
            className="-mb-2 inline-flex min-h-11 items-center text-[14px] text-pn-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-ink"
          >
            {link.label}
          </Link>
        )}
      </span>
      <span className="shrink-0 text-right text-[15px] font-medium leading-[1.5] text-pn-ink">{value}</span>
    </li>
  );
}

export function GoogleGoalCard({
  restaurant,
  locale,
  canWrite,
}: {
  restaurant: PlacesPickerRestaurant;
  locale: UiLocale;
  canWrite: boolean;
}) {
  const copy = COPY[locale];
  const titleId = useId();
  const placeId = resolveRestaurantPlaceId(restaurant);
  const [data, setData] = useState<Loaded | null | 'loading'>('loading');
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState<number | 'none' | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void load(restaurant, placeId).then((next) => {
      if (!cancelled) setData(next);
    });
    return () => {
      cancelled = true;
    };
    // Only the business and its listing matter; the row object is rebuilt on every list refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurant.id, placeId]);

  const save = useCallback(
    async (goal: number | null) => {
      setSaving(goal ?? 'none');
      setFailed(false);
      try {
        const res = await fetch(`/api/restaurants/${encodeURIComponent(restaurant.id)}/google/goal`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ goal }),
        });
        if (!res.ok) throw new Error(String(res.status));
        setData((prev) => (prev && prev !== 'loading' ? { ...prev, goal } : prev));
        setPicking(false);
      } catch {
        setFailed(true);
      } finally {
        setSaving(null);
      }
    },
    [restaurant.id],
  );

  if (data === 'loading') return placeId ? <GoalSkeleton /> : null;
  // Nothing to say without a listing or stored reviews.
  if (!data || (!placeId && !data.stored)) return null;

  const { goal, standing } = data;
  const rating = (v: number) => formatRating(v, locale);
  const count = (v: number) => formatCount(v, locale);
  const plan = goal !== null && standing ? planGoal(goal, standing, data.stored?.recent ?? null) : null;
  const options = standing ? goalOptions(standing) : [];
  const showOptions = canWrite && options.length > 0 && (goal === null || picking || plan?.reached === true);
  // A viewer without a goal has nothing to read or do here.
  if (!canWrite && goal === null) return null;

  return (
    <section aria-labelledby={titleId} className="bz-card p-5 sm:p-6">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={titleId} className="pn-card-title text-pn-ink">
            {copy.title}
          </h2>
          {goal === null && standing && options.length > 0 && (
            <p className="mt-1 text-[14px] leading-[1.5] text-pn-muted">{copy.intro}</p>
          )}
        </div>
        {canWrite && goal !== null && !showOptions && options.length > 0 && (
          <button type="button" className="bz-btn -my-2 shrink-0" onClick={() => setPicking(true)}>
            {copy.change}
          </button>
        )}
      </header>

      {!standing ? (
        <p className="mt-1.5 text-[14px] leading-[1.55] text-pn-muted">
          {goal === null ? copy.noRating : copy.unreadable(rating(goal))}
        </p>
      ) : goal === null ? (
        options.length === 0 && <p className="mt-1.5 text-[14px] leading-[1.55] text-pn-muted">{copy.top}</p>
      ) : plan?.reached ? (
        <div role="status" className="mt-2">
          <p className="text-[17px] font-medium leading-snug text-pn-ink">{copy.reached(rating(goal))}</p>
          <p className="mt-1 text-[14px] text-pn-muted">{options.length > 0 ? copy.reachedSub : copy.top}</p>
        </div>
      ) : (
        plan && (
          <>
            <p className="pn-num mt-3 text-[32px] leading-none text-pn-ink">
              {rating(standing.average)} <span className="text-pn-muted">→</span> {rating(goal)}
            </p>
            <ul className="pn-list mt-2">
              <Row label={copy.left} value={copy.leftValue(count(plan.reviewsNeeded))} sub={copy.leftSub} />
              {plan.pace && data.stored && (
                <Row
                  label={copy.pace}
                  value={plan.pace.kind === 'months' ? copy.months(plan.pace.months) : copy.away}
                  sub={
                    plan.pace.kind === 'months'
                      ? copy.paceSub(count(data.stored.recent.count), rating(data.stored.recent.average ?? 0))
                      : copy.awaySub(rating(data.stored.recent.average ?? 0))
                  }
                  link={
                    plan.pace.kind === 'away'
                      ? { href: `/${locale}/dashboard/feedbacks?tab=low&restaurantId=${restaurant.id}`, label: copy.lowLink }
                      : undefined
                  }
                />
              )}
              <Row
                label={copy.sent}
                value={count(data.sent30)}
                sub={copy.sentSub}
                link={{ href: `/${locale}/dashboard/qr?restaurantId=${restaurant.id}`, label: copy.qrLink }}
              />
            </ul>
          </>
        )
      )}

      {showOptions && (
        <div className="mt-4">
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {options.map((o) => (
              <li key={o.goal}>
                <button
                  type="button"
                  aria-pressed={o.goal === goal}
                  disabled={saving !== null}
                  aria-busy={saving === o.goal || undefined}
                  onClick={() => void save(o.goal)}
                  className={`flex min-h-[68px] w-full flex-col justify-center rounded-[16px] border px-3.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-ink sm:px-4 ${
                    o.goal === goal || saving === o.goal
                      ? 'border-pn-ink bg-pn-accent-soft'
                      : 'border-pn-line-strong bg-white hover:border-pn-ink'
                  }`}
                >
                  <span className="pn-num text-[20px] leading-tight text-pn-ink">{rating(o.goal)}</span>
                  <span className="text-[13px] text-pn-muted">{copy.needed(count(o.reviewsNeeded))}</span>
                </button>
              </li>
            ))}
          </ul>
          {goal !== null && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="bz-btn" disabled={saving !== null} onClick={() => void save(null)}>
                {copy.remove}
              </button>
              {picking && (
                <button type="button" className="bz-btn" disabled={saving !== null} onClick={() => setPicking(false)}>
                  {copy.cancel}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {failed && (
        <p role="alert" className="mt-3 text-[14px] text-pn-negative">
          {copy.saveError}
        </p>
      )}
      {standing && (
        <p className="mt-3 max-w-[90ch] text-[13px] leading-[1.55] text-pn-muted">
          {[showOptions ? copy.optionNote : null, copy.rule, data.fromMaps ? `${copy.maps}.` : null].filter(Boolean).join(' ')}
        </p>
      )}
    </section>
  );
}
