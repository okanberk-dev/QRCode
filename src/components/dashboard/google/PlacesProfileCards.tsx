'use client';

/**
 * What Google Maps says about the business: `BusinessCard` and
 * `ProfileChecklist` (Google İşletme Profili page), `RatingStrip` and
 * `SampleReviews` (Yorumlar → Google yorumları).
 *
 * Everything here renders Places data LIVE and unmodified: nothing is stored,
 * summarised or re-ranked (CLAUDE.md §5.1.2). Every card carries the visible
 * text "Google Maps" (attribution, >= 12 px).
 */

import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowRight, Check, ExternalLink, RefreshCw, X } from 'lucide-react';
import { Badge, StarRow } from '@/components/ui';
import { PanoNumber } from '@/components/panel/pano/PanoNumber';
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
    title: "Google'daki işletmeniz",
    tempClosed: 'Geçici olarak kapalı',
    permClosed: 'Kalıcı olarak kapandı',
    noRating: 'Henüz Google puanı yok',
    reviewCount: (n: string) => `${n} Google yorumu`,
    stars: (value: string) => `5 üzerinden ${value} yıldız`,
    openOnGoogle: "Google'da aç",
    change: 'Başka işletme seç',
    refresh: 'Yenile',
    refreshing: 'Yenileniyor',
    refreshWait: (n: number) => `${n} sn sonra`,
    profileCheck: 'Profil kontrolünü aç',
    checklistTitle: 'Profil kontrolü',
    checklistCount: (done: number, total: number) => `${done}/${total} tamam`,
    stateDone: 'Tamam',
    stateTodo: 'Eksik',
    stateCritical: 'Dikkat gerekiyor',
    editOnGoogle: "Google'da düzenle",
    ownerNote:
      "Bu bilgileri Google'da profilin sahibi düzenler. Profil sizin değilse Google'daki sayfasında “İşletmenin sahibi siz misiniz?” bağlantısını kullanın.",
    reviewsTitle: "Google'dan örnek yorumlar",
    reviewsNote:
      'Google, bir işletme için en fazla 5 yorum paylaşır; bunlar en yeni yorumlar olmayabilir.',
    reviewsEmpty: 'Google bu işletme için henüz yorum paylaşmıyor.',
    noText: 'Yazılı yorum yok.',
    lowRating: 'Düşük puan',
    viewOnGoogle: "Google'da gör",
    allReviews: "Tüm yorumları Google'da gör",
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
    title: 'Your business on Google',
    tempClosed: 'Temporarily closed',
    permClosed: 'Permanently closed',
    noRating: 'No Google rating yet',
    reviewCount: (n: string) => `${n} Google reviews`,
    stars: (value: string) => `${value} out of 5 stars`,
    openOnGoogle: 'Open on Google',
    change: 'Pick another business',
    refresh: 'Refresh',
    refreshing: 'Refreshing',
    refreshWait: (n: number) => `in ${n}s`,
    profileCheck: 'Open the profile check',
    checklistTitle: 'Profile check',
    checklistCount: (done: number, total: number) => `${done}/${total} done`,
    stateDone: 'Done',
    stateTodo: 'Missing',
    stateCritical: 'Needs attention',
    editOnGoogle: 'Edit on Google',
    ownerNote:
      'The owner of the profile edits these details on Google. If it is not yours yet, use the “Own this business?” link on its Google page.',
    reviewsTitle: 'Sample reviews from Google',
    reviewsNote: 'Google shares at most 5 reviews per business; they may not be the newest.',
    reviewsEmpty: "Google isn't sharing any reviews for this business yet.",
    noText: 'No written comment.',
    lowRating: 'Low rating',
    viewOnGoogle: 'View on Google',
    allReviews: 'See all reviews on Google',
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

/** Rating, stars and review count, as Google shows them. */
function Rating({ profile, locale, size }: { profile: PlacesProfile; locale: UiLocale; size: string }) {
  const copy = useCopy(locale);
  if (profile.rating === null) return <p className="text-[16px] text-pn-ink">{copy.noRating}</p>;
  const text = formatRating(profile.rating, locale);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      <PanoNumber value={text} locale={locale} className={`${size} leading-none text-pn-ink`} />
      <div className="space-y-1">
        <StarRow value={Math.round(profile.rating)} size={16} color="#111110" ariaLabel={copy.stars(text)} />
        {profile.ratingCount !== null && (
          <p className="text-[13px] text-pn-muted">{copy.reviewCount(formatCount(profile.ratingCount, locale))}</p>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// BusinessCard (Google İşletme Profili)
// ─────────────────────────────────────────────────────────────────────────

export interface BusinessCardProps {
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
  /** Under a divider: the Google account row. */
  children?: ReactNode;
}

/** The listing the owner picked: who it is, its rating, and the ways to change or open it. */
export function BusinessCard({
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
  children,
}: BusinessCardProps) {
  const copy = useCopy(locale);
  const headingId = useId();
  const mapsHref = profile.mapsUri ?? placeMapsUrl(profile.placeId);
  const disabled = refreshing || refreshWait > 0 || refreshBlocked;
  const closed =
    profile.businessStatus === 'CLOSED_TEMPORARILY'
      ? { kind: 'warn' as const, label: copy.tempClosed }
      : profile.businessStatus === 'CLOSED_PERMANENTLY'
        ? { kind: 'danger' as const, label: copy.permClosed }
        : null;

  return (
    <section aria-labelledby={headingId} className={`bz-card flex flex-col p-5 sm:p-6 ${className}`}>
      <h2
        id={headingId}
        ref={headingRef as RefObject<HTMLHeadingElement>}
        tabIndex={-1}
        className="pn-card-title text-pn-ink outline-none"
      >
        {copy.title}
      </h2>

      <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
        <div className="min-w-0">
          <p className="break-words text-[18px] font-medium leading-snug text-pn-ink">{profile.name ?? fallbackName}</p>
          {profile.address && (
            <p className="mt-1 break-words text-[14px] leading-[1.5] text-pn-muted">{profile.address}</p>
          )}
          {closed && (
            <Badge kind={closed.kind} className="mt-2">
              {closed.label}
            </Badge>
          )}
        </div>
        <div className="shrink-0">
          <Rating profile={profile} locale={locale} size="text-[48px]" />
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <ExtLink href={mapsHref} locale={locale} className="bz-btn-ghost min-h-11 max-sm:flex-1">
          {copy.openOnGoogle}
          <ExternalLink size={14} aria-hidden="true" />
        </ExtLink>
        {onChange && (
          <button type="button" onClick={onChange} className="bz-btn-ghost min-h-11 max-sm:flex-1">
            {copy.change}
          </button>
        )}
      </div>

      {children ? <div className="mt-5 border-t border-pn-line pt-5">{children}</div> : null}

      <div className="mt-auto flex flex-wrap items-center gap-x-3 pt-4 text-[12px] leading-[1.6] text-pn-muted">
        <span>
          {copy.source}: {copy.sourceName}, {copy.lastCheck} <RelativeTime iso={fetchedAt} locale={locale} />
        </span>
        <button
          type="button"
          aria-disabled={disabled}
          onClick={() => {
            if (!disabled) onRefresh();
          }}
          className={`inline-flex min-h-11 items-center gap-1.5 font-medium underline-offset-2 ${
            disabled ? 'cursor-not-allowed' : 'text-pn-ink underline'
          }`}
        >
          <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''} aria-hidden="true" />
          {refreshing ? copy.refreshing : refreshWait > 0 ? `${copy.refresh} (${copy.refreshWait(refreshWait)})` : copy.refresh}
        </button>
        {profile.attributions.map((a) => (
          <span key={`${a.provider}-${a.providerUri ?? ''}`}>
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
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// RatingStrip (Yorumlar → Google yorumları, no account connected yet)
// ─────────────────────────────────────────────────────────────────────────

export function RatingStrip({
  profile,
  fallbackName,
  locale,
  headingRef,
  profileHref,
}: {
  profile: PlacesProfile;
  fallbackName: string;
  locale: UiLocale;
  headingRef: RefObject<HTMLElement | null>;
  /** Google İşletme Profili page of this business. */
  profileHref: string;
}) {
  const copy = useCopy(locale);
  return (
    <section
      ref={headingRef as RefObject<HTMLElement>}
      tabIndex={-1}
      aria-label={copy.title}
      className="bz-card flex flex-col gap-4 p-5 outline-none sm:flex-row sm:items-center sm:justify-between sm:px-6"
    >
      <Rating profile={profile} locale={locale} size="text-[40px]" />
      <div className="min-w-0 sm:text-right">
        <p className="break-words text-[14px] text-pn-ink">{profile.name ?? fallbackName}</p>
        <p className="text-[12px] text-pn-muted">
          {copy.source}: {copy.sourceName}
        </p>
        <Link
          href={profileHref}
          className="inline-flex min-h-11 items-center text-[13px] font-medium text-pn-ink underline underline-offset-2"
        >
          {copy.profileCheck}
        </Link>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// ProfileChecklist
// ─────────────────────────────────────────────────────────────────────────

function ChecklistRow({ item, locale }: { item: PlacesChecklistItem; locale: UiLocale }) {
  const copy = useCopy(locale);
  // Icon + word, never colour alone: a missing item carries a visible word
  // badge; a done item is the check icon plus a screen-reader-only "Tamam".
  const tone =
    item.state === 'done'
      ? { icon: <Check size={14} strokeWidth={3} />, cls: 'bg-pn-accent-soft text-[#3F5200]', word: copy.stateDone }
      : item.state === 'todo'
        ? { icon: <AlertCircle size={14} strokeWidth={2.5} />, cls: 'bg-pn-warn-soft text-pn-warn', word: copy.stateTodo }
        : { icon: <X size={14} strokeWidth={3} />, cls: 'bg-pn-negative-soft text-pn-negative', word: copy.stateCritical };

  return (
    <li className="flex items-start gap-3 py-3">
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${tone.cls}`}
      >
        {tone.icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] font-medium text-pn-ink">
            {item.state === 'done' && <span className="sr-only">{tone.word}: </span>}
            {item.label}
            {item.state !== 'done' && (
              <Badge kind={item.state === 'todo' ? 'warn' : 'danger'} dot={false}>
                {tone.word}
              </Badge>
            )}
          </span>
          {item.value &&
            (item.href ? (
              <ExtLink
                href={item.href}
                locale={locale}
                className="-my-3 inline-block break-all py-3 text-[13px] text-pn-ink underline underline-offset-2"
              >
                {item.value}
              </ExtLink>
            ) : (
              <span className="break-words text-[13px] text-pn-muted">{item.value}</span>
            ))}
        </div>
        {item.help && (
          <p
            className={`mt-1 text-[13px] leading-[1.55] ${item.state === 'critical' ? 'text-pn-negative' : 'text-pn-muted'}`}
          >
            {item.help}
          </p>
        )}
      </div>
    </li>
  );
}

export function ProfileChecklist({
  profile,
  locale,
  className = '',
}: {
  profile: PlacesProfile;
  locale: UiLocale;
  className?: string;
}) {
  const copy = useCopy(locale);
  const headingId = useId();
  const checklist = buildPlacesChecklist(profile, locale);
  const hasGaps = checklist.items.some((i) => i.state !== 'done');

  return (
    <section aria-labelledby={headingId} className={`bz-card p-5 sm:p-6 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={headingId} className="pn-card-title text-pn-ink">
          {copy.checklistTitle}
        </h2>
        {/* A plain count of six items — not a score, no percentage anywhere. */}
        <p className="text-[13px] font-medium text-pn-ink">{copy.checklistCount(checklist.done, checklist.total)}</p>
      </div>
      <div aria-hidden="true" className="mt-3 flex gap-1">
        {checklist.items.map((item) => (
          <span
            key={item.id}
            className={`h-1.5 flex-1 rounded-full ${item.state === 'done' ? 'bg-pn-accent' : 'bg-pn-line'}`}
          />
        ))}
      </div>

      <ul className="mt-3 divide-y divide-pn-line">
        {checklist.items.map((item) => (
          <ChecklistRow key={item.id} item={item} locale={locale} />
        ))}
      </ul>

      {checklist.tips.map((tip) => (
        <div key={tip.id} className="mt-3 rounded-[20px] border border-pn-line bg-pn-canvas p-3.5">
          <p className="text-[13px] leading-[1.6] text-pn-muted">{tip.text}</p>
          <Link
            href={tip.ctaHref}
            className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-[13px] font-medium text-pn-ink underline underline-offset-2"
          >
            {tip.ctaLabel}
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>
      ))}

      <div className="mt-4 space-y-3 border-t border-pn-line pt-4">
        {hasGaps && (
          <ExtLink
            href="https://business.google.com/locations"
            locale={locale}
            className="bz-btn-ghost min-h-11 w-full"
          >
            {copy.editOnGoogle}
            <ExternalLink size={14} aria-hidden="true" />
          </ExtLink>
        )}
        {hasGaps && <p className="text-[13px] leading-[1.6] text-pn-muted">{copy.ownerNote}</p>}
        <p className="text-[12px] font-normal text-pn-muted">
          {copy.source}: {copy.sourceName}
        </p>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// SampleReviews
// ─────────────────────────────────────────────────────────────────────────

function ReviewAvatar({ src, name }: { src: string | null; name: string }) {
  const [broken, setBroken] = useState(false);
  const initial = (Array.from(name.trim())[0] ?? '?').toLocaleUpperCase('tr-TR');
  if (!src || broken) {
    return (
      <span
        aria-hidden="true"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-pn-accent-soft text-[12px] font-medium text-[#3F5200]"
      >
        {initial}
      </span>
    );
  }
  // Google's own avatar CDN: a plain <img> on purpose (no next/image proxy),
  // no referrer, and an initial fallback when it cannot load.
  return (
    <img
      src={src}
      alt=""
      width={28}
      height={28}
      referrerPolicy="no-referrer"
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
      className="h-7 w-7 shrink-0 rounded-full bg-pn-line object-cover"
    />
  );
}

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
        className={`whitespace-pre-wrap break-words text-[14px] leading-[1.6] text-pn-ink ${expanded ? '' : 'line-clamp-4'}`}
      >
        {text}
      </p>
      {(overflowing || expanded) && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={textId}
          onClick={() => setExpanded((v) => !v)}
          className="-mt-1 inline-flex min-h-11 items-center text-[13px] font-medium text-pn-ink underline underline-offset-2"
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
    <li className="space-y-2 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <ReviewAvatar src={review.authorPhotoUri} name={author} />
        {review.authorUri ? (
          <ExtLink
            href={review.authorUri}
            locale={locale}
            className="inline-flex min-h-11 items-center text-[14px] font-medium text-pn-ink underline-offset-2 hover:underline sm:min-h-0"
          >
            {author}
          </ExtLink>
        ) : (
          <span className="text-[14px] font-medium text-pn-ink">{author}</span>
        )}
        {review.publishedAt && (
          <span className="text-[12px] text-pn-muted">
            <RelativeTime iso={review.publishedAt} locale={locale} full />
          </span>
        )}
        {review.rating !== null && (
          <StarRow
            value={review.rating}
            size={13}
            color="#000000"
            ariaLabel={copy.stars(String(review.rating))}
          />
        )}
        {review.rating !== null && review.rating <= 3 && <Badge kind="warn">{copy.lowRating}</Badge>}
      </div>
      {review.text ? (
        <ClampedText text={review.text} locale={locale} />
      ) : (
        <p className="text-[13px] text-pn-muted">{copy.noText}</p>
      )}
      {review.mapsUri && (
        <ExtLink
          href={review.mapsUri}
          locale={locale}
          className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-medium text-pn-ink underline underline-offset-2"
        >
          {copy.viewOnGoogle}
          <ExternalLink size={12} aria-hidden="true" />
        </ExtLink>
      )}
    </li>
  );
}

export function SampleReviews({
  profile,
  locale,
}: {
  profile: PlacesProfile;
  locale: UiLocale;
}) {
  const copy = useCopy(locale);
  const headingId = useId();
  const mapsHref = profile.mapsUri ?? placeMapsUrl(profile.placeId);
  return (
    <section aria-labelledby={headingId} className="bz-card">
      <div className="border-b border-pn-line p-4 sm:p-5">
        <h2 id={headingId} className="pn-card-title text-pn-ink">
          {copy.reviewsTitle}
        </h2>
        <p className="mt-1.5 text-[13px] leading-[1.55] text-pn-muted">{copy.reviewsNote}</p>
      </div>
      {profile.reviews.length === 0 ? (
        <p className="p-4 text-[13px] leading-[1.6] text-pn-muted sm:p-5">{copy.reviewsEmpty}</p>
      ) : (
        <ul className="divide-y divide-pn-line">
          {profile.reviews.map((review, index) => (
            <ReviewRow key={`${review.publishedAt ?? 'r'}-${index}`} review={review} locale={locale} />
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-1 border-t border-pn-line p-4 sm:p-5">
        <ExtLink
          href={mapsHref}
          locale={locale}
          className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-medium text-pn-ink underline underline-offset-2"
        >
          {copy.allReviews}
          <ExternalLink size={13} aria-hidden="true" />
        </ExtLink>
        <p className="text-[12px] font-normal text-pn-muted">
          {copy.source}: {copy.sourceName}
        </p>
      </div>
    </section>
  );
}
