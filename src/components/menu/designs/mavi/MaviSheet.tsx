'use client';

import { useId, useRef } from 'react';
import { ALLERGEN_META, BADGE_META, knownAllergens, knownBadges } from '../../menu-labels';
import type { MenuSheetProps } from '../../shared/types';
import { useSheetA11y } from '../../shared/useSheetA11y';
import { MaviPhoto, priceText } from './MaviBits';

/**
 * The item page: "← geri", the name in large lower case, then label / value
 * pairs (price, about, details, allergens) and the photo underneath — like a
 * wine card's tasting notes. A bottom sheet on narrow screens, a centred
 * card from 36rem (container query on the overlay).
 */
export default function MaviSheet({ item, ctx, onClose }: MenuSheetProps) {
  const { d, copy, locale, priceLocale } = ctx;
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useSheetA11y(panelRef, closeRef, onClose);

  const badges = knownBadges(item.badges);
  const allergens = knownAllergens(item.allergens);

  return (
    <div className="@container/sheet fixed inset-0 z-50">
      <div aria-hidden onClick={onClose} className="bzm-fade-in absolute inset-0 bg-[rgb(0_0_0/.45)]" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="bzm-sheet-in absolute inset-x-0 bottom-0 flex max-h-[92%] flex-col overflow-hidden rounded-t-[24px] bg-(--m-bg) text-(--m-ink) shadow-[0_-12px_40px_-12px_rgb(0_0_0/.3)] @xl/sheet:inset-x-auto @xl/sheet:bottom-auto @xl/sheet:top-1/2 @xl/sheet:left-1/2 @xl/sheet:max-h-[min(88%,820px)] @xl/sheet:w-[min(520px,calc(100%-48px))] @xl/sheet:-translate-x-1/2 @xl/sheet:-translate-y-1/2 @xl/sheet:rounded-[24px]"
      >
        <div className="overflow-y-auto overscroll-contain px-5 pt-3 pb-[max(24px,env(safe-area-inset-bottom))] @md/sheet:px-7 @md/sheet:pt-5">
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="mv-case -mx-1 inline-flex min-h-11 items-center gap-2 px-1 text-[16px] focus-visible:outline-2 focus-visible:outline-(--m-focus)"
          >
            <span aria-hidden>←</span>
            {copy.back}
          </button>

          <h2 id={titleId} className="mv-sheet-title mv-case mt-4 !text-[32px] !leading-[1.05] [overflow-wrap:anywhere]">
            {item.name}
          </h2>

          <dl className="mt-7 space-y-5 text-[15px] leading-[22px]">
            <div>
              <dt className="mv-label">{copy.price}</dt>
              <dd className="mt-1 tabular-nums">
                <span className={item.isOutOfStock ? 'text-(--m-muted) line-through' : ''}>{priceText(item, priceLocale)}</span>
                {item.isOutOfStock && <span className="mv-case ml-2">{copy.soldOutSheet}</span>}
              </dd>
            </div>
            {item.description && (
              <div>
                <dt className="mv-label">{copy.about}</dt>
                <dd className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{item.description}</dd>
              </div>
            )}
            {badges.length > 0 && (
              <div>
                <dt className="mv-label">{copy.features}</dt>
                <dd className="mv-case mt-1">{badges.map((b) => BADGE_META[b][locale]).join(', ')}</dd>
              </div>
            )}
            {allergens.length > 0 && (
              <div>
                <dt className="mv-label">{copy.allergenInfo}</dt>
                <dd className="mt-1">
                  {allergens.map((a) => ALLERGEN_META[a][locale]).join(', ')}
                  <p className="mt-1.5 text-[13px] leading-[19px] text-(--m-muted)">{copy.allergenDisclaimer}</p>
                </dd>
              </div>
            )}
          </dl>

          <MaviPhoto
            src={item.imageUrl}
            tone={d.options.photos}
            alt={item.name}
            eager
            soldOut={item.isOutOfStock}
            className="relative mt-8 aspect-[4/3] w-full rounded-[14px]"
          />
        </div>
      </div>
    </div>
  );
}
