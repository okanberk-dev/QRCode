'use client';

/**
 * The cards of the Google profile view: RatingCard (+ the one-line strip),
 * ProfileChecklist and SampleReviews.
 *
 * Everything here renders Places data LIVE and unmodified: nothing is stored,
 * summarised or re-ranked (CLAUDE.md §5.1.2). Every card carries the visible
 * text "Google Maps" (attribution, 13 px, regular weight, >= 4.5:1).
 *
 * Placement classes (`lg:col-start-*`) come from the parent through
 * `className` so the same cards work in the 2-column grid and in the
 * single-column compact layout.
 */

import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { StarRow } from '@/components/ui';
import { RatingBadge } from '@/components/dashboard/feedbacks/RatingBadge';
import {
  buildPlacesChecklist,
  type PlacesChecklistItem,
  type PlacesProfile,
  type PlacesReview,
} from '@/lib/google-places';
import { formatFullDateTimeInTimeZone, formatStampInTimeZone } from '@/lib/timezone';
import {
  formatCount,
  formatRating,
  formatRelativeTime,
  placeMapsUrl,
  type UiLocale,
} from './places-client';

const COPY = {
  tr: {
    newTab: '(yeni sekmede açılır)',
    source: 'Kaynak',
    sourceName: 'Google Maps',
    lastCheck: 'son kontrol',
    provider: 'Veri sağlayıcı',
    profileLabel: 'Google profili',
    tempClosed: 'Geçici olarak kapalı',
    permClosed: 'Kalıcı olarak kapandı',
    noRating: 'Henüz Google puanı yok',
    reviewCount: (n: string) => `${n} Google yorumu`,
    stars: (value: string) => `5 üzerinden ${value} yıldız`,
    openOnGoogle: "Google'da aç",
    change: 'İşletmeyi değiştir',
    refresh: 'Yenile',
    refreshing: 'Yenileniyor',
    refreshWait: (n: number) => `${n} sn sonra`,
    compactPrefix: "Google'da herkese açık puan",
    compactNoRating: 'henüz yok',
    compactReviews: (n: string) => `${n} yorum`,
    checklistTitle: 'Profil kontrolü',
    checklistCount: (done: number, total: number) => `${total} maddeden ${done} tamam`,
    stateDone: 'Tamam',
    stateTodo: 'Eksik',
    stateCritical: 'Dikkat gerekiyor',
    editOnGoogle: "Google'da düzenle",
    ownerNote:
      "Bu bilgileri Google'da yalnız profilin sahibi düzenler. Henüz sahiplenmediyseniz profil sayfanızdan başlayın.",
    openProfile: 'Profilimi aç',
    reviewsTitle: "Google'daki yorumlardan",
    reviewsNote: 'Google en çok 5 yorum paylaşır, en yenileri olmayabilir.',
    reviewsEmpty: 'Google bu işletme için henüz yorum paylaşmıyor.',
    noText: 'Yalnız puan verdi',
    viewOnGoogle: "Google'da gör",
    allReviews: "Tüm yorumları Google'da gör",
    replyLink: 'Buradan yanıt verin',
    showMore: 'Devamını göster',
    showLess: 'Daha az göster',
    anonymous: 'Google kullanıcısı',
  },
  en: {
    newTab: '(opens in a new tab)',
    source: 'Source',
    sourceName: 'Google Maps',
    lastCheck: 'last checked',
    provider: 'Data provider',
    profileLabel: 'Google profile',
    tempClosed: 'Temporarily closed',
    permClosed: 'Permanently closed',
    noRating: 'No Google rating yet',
    reviewCount: (n: string) => `${n} Google reviews`,
    stars: (value: string) => `${value} out of 5 stars`,
    openOnGoogle: 'Open on Google',
    change: 'Change the business',
    refresh: 'Refresh',
    refreshing: 'Refreshing',
    refreshWait: (n: number) => `in ${n}s`,
    compactPrefix: 'Public rating on Google',
    compactNoRating: 'none yet',
    compactReviews: (n: string) => `${n} reviews`,
    checklistTitle: 'Profile check',
    checklistCount: (done: number, total: number) => `${done} of ${total} done`,
    stateDone: 'Done',
    stateTodo: 'Missing',
    stateCritical: 'Needs attention',
    editOnGoogle: 'Edit on Google',
    ownerNote:
      "Only the profile's owner can edit these on Google. If you haven't claimed it yet, start from your profile page.",
    openProfile: 'Open my profile',
    reviewsTitle: 'From your Google reviews',
    reviewsNote: 'Google shares at most 5 reviews; they may not be the newest.',
    reviewsEmpty: "Google isn't sharing any reviews for this business yet.",
    noText: 'Rating only',
    viewOnGoogle: 'View on Google',
    allReviews: 'See all reviews on Google',
    replyLink: 'Reply from here',
    showMore: 'Show more',
    showLess: 'Show less',
    anonymous: 'Google user',
  },
} as const;

function useCopy(locale: UiLocale) {
  return COPY[locale === 'en' ? 'en' : 'tr'];
}

// ─────────────────────────────────────────────────────────────────────────
// Small shared pieces
// ─────────────────────────────────────────────────────────────────────────

/** External link: new tab, no opener/referrer, announced to screen readers. */
function ExtLink({
  href,
  className,
  locale,
  children,
}: {
  href: string;
  className?: string;
  locale: UiLocale;
  children: ReactNode;
}) {
  const copy = useCopy(locale);
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
      <span className="sr-only"> {copy.newTab}</span>
    </a>
  );
}

/** "3 hours ago", re-computed every 30 s; the absolute time is the tooltip. */
function RelativeTime({ iso, locale, full = false }: { iso: string; locale: UiLocale; full?: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const label = formatRelativeTime(iso, locale, now);
  if (!label) return null;
  const title = full ? formatFullDateTimeInTimeZone(iso, locale) : formatStampInTimeZone(iso, locale);
  return (
    <time dateTime={iso} title={title || undefined}>
      {label}
    </time>
  );
}

/** Text link of these cards, 44px high. */
const LINK =
  'inline-flex min-h-11 items-center text-[14px] text-pn-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-ink';

function StatusWord({ status, locale }: { status: PlacesProfile['businessStatus']; locale: UiLocale }) {
  const copy = useCopy(locale);
  // An open business needs no word; a closed one does.
  if (status === 'CLOSED_TEMPORARILY') return <span className="text-pn-warn">{copy.tempClosed}</span>;
  if (status === 'CLOSED_PERMANENTLY') return <span className="text-pn-negative">{copy.permClosed}</span>;
  return null;
}

// ─────────────────────────────────────────────────────────────────────────
// RatingCard
// ─────────────────────────────────────────────────────────────────────────

export interface RatingCardProps {
  profile: PlacesProfile;
  /** Buaze business name, used when Google sends no display name. */
  fallbackName: string;
  fetchedAt: string;
  locale: UiLocale;
  /** Focus target after a successful pick (`tabIndex={-1}` heading). */
  headingRef: RefObject<HTMLElement | null>;
  className?: string;
  /** Re-open the picker above the profile; undefined hides the button. */
  onChange?: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  /** Seconds until `Yenile` works again (0 = ready). */
  refreshWait: number;
  /** True when the daily refresh limit was reached: the button stays disabled. */
  refreshBlocked: boolean;
}

export function RatingCard({
  profile,
  fallbackName,
  fetchedAt,
  locale,
  headingRef,
  className = '',
  onChange,
  onRefresh,
  refreshing,
  refreshWait,
  refreshBlocked,
}: RatingCardProps) {
  const copy = useCopy(locale);
  const headingId = useId();
  const name = profile.name ?? fallbackName;
  const mapsHref = profile.mapsUri ?? placeMapsUrl(profile.placeId);
  const disabled = refreshing || refreshWait > 0 || refreshBlocked;
  const ratingText = profile.rating !== null ? formatRating(profile.rating, locale) : null;

  return (
    <section aria-labelledby={headingId} className={`bz-card p-5 sm:p-6 ${className}`}>
      <h2
        id={headingId}
        ref={headingRef as RefObject<HTMLHeadingElement>}
        tabIndex={-1}
        className="pn-card-title break-words text-pn-ink outline-none"
      >
        {name}
      </h2>
      <p className="mt-0.5 flex flex-wrap gap-x-4 text-[14px] leading-[1.55] text-pn-muted">
        {[profile.category, profile.address].filter(Boolean).map((part) => (
          <span key={part} className="min-w-0 break-words">
            {part}
          </span>
        ))}
        <StatusWord status={profile.businessStatus} locale={locale} />
      </p>

      {ratingText !== null && profile.rating !== null ? (
        <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="pn-num text-[40px] leading-none text-pn-ink">{ratingText}</span>
          <StarRow
            value={Math.round(profile.rating)}
            size={16}
            color="#111110"
            emptyColor="#D9D9D9"
            ariaLabel={copy.stars(ratingText)}
          />
          {profile.ratingCount !== null && (
            <span className="text-[14px] text-pn-muted">
              {copy.reviewCount(formatCount(profile.ratingCount, locale))}
            </span>
          )}
        </p>
      ) : (
        <p className="mt-4 text-[15px] text-pn-ink">{copy.noRating}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-5">
        <ExtLink href={mapsHref} locale={locale} className={LINK}>
          {copy.openOnGoogle}
        </ExtLink>
        <button
          type="button"
          aria-disabled={disabled}
          aria-busy={refreshing || undefined}
          onClick={() => {
            if (!disabled) onRefresh();
          }}
          className={`${LINK} ${disabled ? 'cursor-default !text-pn-muted !no-underline' : ''}`}
        >
          {refreshing ? copy.refreshing : refreshWait > 0 ? `${copy.refresh} (${copy.refreshWait(refreshWait)})` : copy.refresh}
        </button>
        {onChange && (
          <button type="button" onClick={onChange} className={LINK}>
            {copy.change}
          </button>
        )}
      </div>

      <p className="mt-1 text-[13px] leading-[1.6] text-pn-muted">
        {copy.source}: {copy.sourceName}, {copy.lastCheck} <RelativeTime iso={fetchedAt} locale={locale} />
        {profile.attributions.map((a) => (
          <span key={`${a.provider}-${a.providerUri ?? ''}`}>
            {'. '}
            {copy.provider}:{' '}
            {a.providerUri ? (
              <ExtLink href={a.providerUri} locale={locale} className="underline underline-offset-2">
                {a.provider}
              </ExtLink>
            ) : (
              a.provider
            )}
          </span>
        ))}
      </p>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// One-line strip (the optional reply feature is fully set up)
// ─────────────────────────────────────────────────────────────────────────

export function RatingStrip({
  profile,
  locale,
  headingRef,
  className = '',
}: {
  profile: PlacesProfile;
  locale: UiLocale;
  headingRef: RefObject<HTMLElement | null>;
  className?: string;
}) {
  const copy = useCopy(locale);
  const mapsHref = profile.mapsUri ?? placeMapsUrl(profile.placeId);
  const rating = profile.rating !== null ? formatRating(profile.rating, locale) : copy.compactNoRating;
  const count = profile.ratingCount !== null ? ` (${copy.compactReviews(formatCount(profile.ratingCount, locale))})` : '';
  return (
    <section
      ref={headingRef as RefObject<HTMLElement>}
      tabIndex={-1}
      aria-label={copy.profileLabel}
      className={`bz-card flex flex-col gap-x-4 px-5 py-3 outline-none sm:flex-row sm:items-center sm:justify-between sm:px-6 ${className}`}
    >
      <p className="text-[14px] leading-[1.6] text-pn-ink">
        {`${copy.compactPrefix}: ${rating}${count}. ${copy.source}: ${copy.sourceName}`}
      </p>
      <ExtLink href={mapsHref} locale={locale} className={`${LINK} shrink-0`}>
        {copy.openOnGoogle}
      </ExtLink>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// ProfileChecklist
// ─────────────────────────────────────────────────────────────────────────

function ChecklistRow({ item, locale }: { item: PlacesChecklistItem; locale: UiLocale }) {
  const copy = useCopy(locale);
  const value =
    item.value &&
    (item.href ? (
      <ExtLink
        href={item.href}
        locale={locale}
        className="-my-3 min-w-0 truncate py-3 text-[14px] text-pn-muted underline underline-offset-2"
      >
        {item.value}
      </ExtLink>
    ) : (
      <span className="min-w-0 truncate text-[14px] text-pn-muted">{item.value}</span>
    ));

  // Done: one line. What is missing gets a word and what to do about it.
  if (item.state === 'done') {
    return (
      <li className="flex min-h-[48px] items-center gap-3 py-2">
        <span className="shrink-0 text-[15px] text-pn-ink">
          <span className="sr-only">{copy.stateDone}: </span>
          {item.label}
        </span>
        <span className="ml-auto flex min-w-0 items-center gap-2.5">
          {value}
          <Check size={16} className="shrink-0 text-pn-positive" aria-hidden="true" />
        </span>
      </li>
    );
  }
  return (
    <li className="py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="shrink-0 text-[15px] font-medium text-pn-ink">{item.label}</span>
          {value}
        </span>
        <span className={`shrink-0 text-[14px] ${item.state === 'todo' ? 'text-pn-warn' : 'text-pn-negative'}`}>
          {item.state === 'todo' ? copy.stateTodo : copy.stateCritical}
        </span>
      </div>
      {item.help && <p className="mt-0.5 text-[14px] leading-[1.5] text-pn-muted">{item.help}</p>}
    </li>
  );
}

export function ProfileChecklist({
  profile,
  locale,
  className = '',
  wide = false,
}: {
  profile: PlacesProfile;
  locale: UiLocale;
  className?: string;
  /** Two columns of rows (used under the one-line strip, full width). */
  wide?: boolean;
}) {
  const copy = useCopy(locale);
  const headingId = useId();
  const checklist = buildPlacesChecklist(profile, locale);
  const hasGaps = checklist.items.some((i) => i.state !== 'done');
  // What is missing first; the rest is only there to be sure.
  const items = [...checklist.items].sort((a, b) => Number(a.state === 'done') - Number(b.state === 'done'));
  const mapsHref = profile.mapsUri ?? placeMapsUrl(profile.placeId);

  return (
    <section aria-labelledby={headingId} className={`bz-card p-5 sm:p-6 ${className}`}>
      <h2 id={headingId} className="pn-card-title text-pn-ink">
        {copy.checklistTitle}
      </h2>
      {/* A plain count of six items — not a score, no percentage anywhere. */}
      <p className="mt-0.5 text-[14px] text-pn-muted">{copy.checklistCount(checklist.done, checklist.total)}</p>

      <ul className={`pn-list mt-2 ${wide ? 'sm:grid sm:grid-cols-2 sm:gap-x-10' : ''}`}>
        {items.map((item) => (
          <ChecklistRow key={item.id} item={item} locale={locale} />
        ))}
      </ul>

      {checklist.tips.map((tip) => (
        <p key={tip.id} className="border-t border-pn-line pt-3 text-[14px] leading-[1.55] text-pn-muted">
          {tip.text}{' '}
          <Link href={tip.ctaHref} className={`${LINK} whitespace-nowrap`}>
            {tip.ctaLabel}
          </Link>
        </p>
      ))}

      {hasGaps && (
        <>
          <ExtLink href="https://business.google.com/locations" locale={locale} className="bz-btn mt-2">
            {copy.editOnGoogle}
          </ExtLink>
          <p className="mt-3 text-[13px] leading-[1.55] text-pn-muted">{copy.ownerNote}</p>
        </>
      )}
      <p className="mt-1 flex flex-wrap items-center justify-between gap-x-4 text-[13px] text-pn-muted">
        <ExtLink href={mapsHref} locale={locale} className={LINK}>
          {copy.openProfile}
        </ExtLink>
        <span>
          {copy.source}: {copy.sourceName}
        </span>
      </p>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// SampleReviews
// ─────────────────────────────────────────────────────────────────────────

/** Four-line clamp with a toggle that only appears when the text overflows. */
function ClampedText({ text, locale }: { text: string; locale: UiLocale }) {
  const copy = useCopy(locale);
  const ref = useRef<HTMLParagraphElement | null>(null);
  const textId = useId();
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || expanded) return;
    const measure = () => setOverflowing(el.scrollHeight > el.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, expanded]);

  return (
    <>
      <p
        ref={ref}
        id={textId}
        className={`whitespace-pre-wrap break-words text-[14px] leading-[1.55] text-pn-ink sm:text-[15px] ${expanded ? '' : 'line-clamp-4'}`}
      >
        {text}
      </p>
      {(overflowing || expanded) && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={textId}
          onClick={() => setExpanded((v) => !v)}
          className={`-my-1 mr-5 ${LINK}`}
        >
          {expanded ? copy.showLess : copy.showMore}
        </button>
      )}
    </>
  );
}

function ReviewRow({ review, locale }: { review: PlacesReview; locale: UiLocale }) {
  const copy = useCopy(locale);
  const author = review.authorName ?? copy.anonymous;
  return (
    <li className="flex gap-3 py-3.5">
      {review.rating !== null ? (
        <RatingBadge rating={review.rating} isTr={locale !== 'en'} className="mt-0.5" />
      ) : (
        <span aria-hidden="true" className="h-10 w-10 shrink-0" />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          {review.authorUri ? (
            <ExtLink
              href={review.authorUri}
              locale={locale}
              className="-my-2.5 min-w-0 truncate py-2.5 text-[15px] font-medium leading-[24px] text-pn-ink underline-offset-4 hover:underline"
            >
              {author}
            </ExtLink>
          ) : (
            <span className="min-w-0 truncate text-[15px] font-medium text-pn-ink">{author}</span>
          )}
          {review.publishedAt && (
            <span className="shrink-0 text-[13px] text-pn-muted">
              <RelativeTime iso={review.publishedAt} locale={locale} full />
            </span>
          )}
        </div>
        {review.text ? (
          <ClampedText text={review.text} locale={locale} />
        ) : (
          <p className="text-[14px] text-pn-muted">{copy.noText}</p>
        )}
        {review.mapsUri && (
          <ExtLink href={review.mapsUri} locale={locale} className={`${LINK} !text-[13px] !text-pn-muted`}>
            {copy.viewOnGoogle}
          </ExtLink>
        )}
      </div>
    </li>
  );
}

export function SampleReviews({
  profile,
  locale,
  className = '',
  replyAnchorId = 'google-reply',
}: {
  profile: PlacesProfile;
  locale: UiLocale;
  className?: string;
  /** Null hides the "reply on Google" link (reply feature not offered). */
  replyAnchorId?: string | null;
}) {
  const copy = useCopy(locale);
  const headingId = useId();
  const mapsHref = profile.mapsUri ?? placeMapsUrl(profile.placeId);
  return (
    <section aria-labelledby={headingId} className={`bz-card p-5 sm:p-6 ${className}`}>
      <h2 id={headingId} className="pn-card-title text-pn-ink">
        {copy.reviewsTitle}
      </h2>
      {profile.reviews.length === 0 ? (
        <p className="mt-1 text-[14px] leading-[1.55] text-pn-muted">{copy.reviewsEmpty}</p>
      ) : (
        <>
          <p className="mt-0.5 text-[14px] leading-[1.55] text-pn-muted">{copy.reviewsNote}</p>
          <ul className="pn-list mt-1">
            {profile.reviews.map((review, index) => (
              <ReviewRow key={`${review.publishedAt ?? 'r'}-${index}`} review={review} locale={locale} />
            ))}
          </ul>
        </>
      )}
      <div className="flex flex-wrap items-center gap-x-5 border-t border-pn-line pt-2 max-sm:mt-1">
        <ExtLink href={mapsHref} locale={locale} className={LINK}>
          {copy.allReviews}
        </ExtLink>
        {replyAnchorId && (
          <a href={`#${replyAnchorId}`} className={LINK}>
            {copy.replyLink}
          </a>
        )}
        <span className="text-[13px] text-pn-muted sm:ml-auto">
          {copy.source}: {copy.sourceName}
        </span>
      </div>
    </section>
  );
}
