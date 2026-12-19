'use client';

import { useEffect, useRef, useState } from 'react';
import { formatPrice } from '@/lib/format';
import { ALLERGEN_META, BADGE_META, knownAllergens, knownBadges, type MenuCopy, type MenuLocale } from '../../menu-labels';
import type { MenuItemView } from '../../PublicMenuView';

/**
 * Wordmark size by name length (graphemes), as a fraction of the menu's width
 * (cqi) with a pixel cap. Deterministic, so the server and the client agree.
 */
export function wordmarkClass(name: string, where: 'hero' | 'footer' | 'splash'): string {
  const n = Array.from(name.trim()).length;
  if (where === 'footer') {
    if (n <= 6) return 'text-[length:min(34cqi,300px)]';
    if (n <= 10) return 'text-[length:min(21cqi,240px)]';
    if (n <= 16) return 'text-[length:min(13cqi,190px)]';
    if (n <= 24) return 'text-[length:min(9cqi,150px)]';
    return 'text-[length:min(7.5cqi,120px)]';
  }
  if (where === 'splash') {
    if (n <= 10) return 'text-[length:min(17vw,104px)]';
    if (n <= 18) return 'text-[length:min(12vw,84px)]';
    return 'text-[length:min(9vw,64px)]';
  }
  if (n <= 6) return 'text-[length:min(27cqi,184px)]';
  if (n <= 10) return 'text-[length:min(20cqi,168px)]';
  if (n <= 16) return 'text-[length:min(15cqi,140px)]';
  if (n <= 24) return 'text-[length:min(11.5cqi,112px)]';
  return 'text-[length:min(9cqi,92px)]';
}

export function priceText(item: MenuItemView, priceLocale: string): string {
  return formatPrice(item.priceCents, item.currency, priceLocale);
}

/**
 * A photo in one of two tones. "mono": grey-scaled and screened onto the
 * design colour, so it prints like the rest of the menu (dark → colour,
 * light → white). "natural": as taken. A broken or missing photo renders
 * nothing (callers keep their own layout). `className` must position the box
 * (`relative` or `absolute`): the image fills it.
 */
export function MaviPhoto({
  src, tone, alt = '', eager = false, soldOut = false, className = '',
}: {
  src: string | null;
  tone: string;
  alt?: string;
  eager?: boolean;
  soldOut?: boolean;
  className?: string;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
    // An image that failed before hydration never fires onError again.
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) setBroken(true);
  }, [src]);
  if (!src || broken) return null;
  return (
    <div
      data-tone={tone === 'natural' ? 'natural' : 'mono'}
      data-sold-out={soldOut || undefined}
      className={`mv-photo isolate overflow-hidden ${className}`}
    >
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        decoding="async"
        loading={eager ? 'eager' : 'lazy'}
        onError={() => setBroken(true)}
        className="absolute inset-0 h-full w-full object-cover"
      />
    </div>
  );
}

/**
 * The one interactive control of an item: `h3 > button`, whose ::after covers
 * the whole article (clicks anywhere bubble as one click to the article). The
 * accessible name carries the price and the sold-out state.
 */
export function MaviItemName({
  item, copy, priceLabel, className = '',
}: {
  item: MenuItemView;
  copy: MenuCopy;
  priceLabel: string;
  className?: string;
}) {
  return (
    <h3 className={`mv-name min-w-0 ${item.isOutOfStock ? 'line-through decoration-1' : ''} ${className}`}>
      <button
        type="button"
        aria-haspopup="dialog"
        className="cursor-pointer text-left [text-transform:inherit] after:absolute after:inset-0 after:z-[1] after:content-[''] focus-visible:outline-none"
      >
        {item.name}
        <span className="sr-only">, {priceLabel}{item.isOutOfStock ? `, ${copy.soldOut}` : ''}</span>
      </button>
    </h3>
  );
}

/** Badges as thin outlined pills, then the full allergen list (never cut). */
export function MaviMeta({
  item, locale, copy, tone, className = '',
}: {
  item: MenuItemView;
  locale: MenuLocale;
  copy: MenuCopy;
  /** On the colour fill (cards) or on paper (list). */
  tone: 'paper' | 'fill';
  className?: string;
}) {
  const badges = knownBadges(item.badges);
  const allergens = knownAllergens(item.allergens);
  if (badges.length === 0 && allergens.length === 0 && !item.isOutOfStock) return null;
  const pill = tone === 'fill'
    ? 'ring-1 ring-current/45 text-(--m-on-fill)'
    : 'ring-1 ring-(--m-rule) text-(--m-ink)';
  const muted = tone === 'fill' ? 'text-(--m-on-fill-muted)' : 'text-(--m-muted)';
  return (
    <div className={`space-y-1.5 ${className}`}>
      {(badges.length > 0 || item.isOutOfStock) && (
        <ul className="flex flex-wrap gap-1">
          {item.isOutOfStock && (
            <li className={`mv-case inline-flex h-5 items-center rounded-full px-2 text-[11px] leading-none font-medium ${pill}`}>
              {copy.soldOut}
            </li>
          )}
          {badges.map((b) => (
            <li key={b} className={`mv-case inline-flex h-5 items-center rounded-full px-2 text-[11px] leading-none ${pill}`}>
              {b === 'sef_onerisi' && <span aria-hidden className="mr-1">★</span>}
              {BADGE_META[b][locale]}
            </li>
          ))}
        </ul>
      )}
      {allergens.length > 0 && (
        <p className={`text-[12px] leading-[17px] ${muted}`}>
          <span className="font-medium">{copy.allergen}:</span>{' '}
          {allergens.map((a) => ALLERGEN_META[a][locale]).join(', ')}
        </p>
      )}
    </div>
  );
}
