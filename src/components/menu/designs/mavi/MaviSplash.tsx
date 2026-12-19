'use client';

import { useRef } from 'react';
import type { MenuSplashProps } from '../../shared/types';
import { SPLASH_OUT_STYLE, useSplashDone } from '../../shared/useSplashDone';
import { wordmarkClass } from './MaviBits';

/** A hand-drawn glass (our own drawing): the outline, and the same shape as the fill's clip. */
const GLASS = 'M7 7 C 19 5.2, 38 7.6, 53 5.6 C 52.2 34, 50.6 64, 48.6 93.4 C 37 95.2, 23.4 93, 11.8 94.6 C 10.4 66, 8.4 36, 7 7 Z';

/**
 * QR arrival: the design colour, the business name (or the logo) and a glass
 * that fills with paper while the menu loads. Drawn in the SSR HTML; the CSS
 * fade hides it even without JavaScript (useSplashDone).
 */
export default function MaviSplash({ ctx, onDone }: MenuSplashProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  useSplashDone(rootRef, onDone);
  const { restaurant, d, copy } = ctx;
  const showLogo = d.options.brand === 'logo' && Boolean(restaurant.menuLogoUrl);

  return (
    <div
      ref={rootRef}
      data-menu-splash=""
      role="status"
      aria-label={copy.splash(restaurant.name)}
      className="fixed inset-0 z-[60] flex touch-none flex-col items-center justify-center overscroll-contain bg-(--m-fill) px-6 text-center text-(--m-on-fill)"
      style={SPLASH_OUT_STYLE}
    >
      {showLogo ? (
        <span className="mv-rise inline-flex max-w-[60%] items-center justify-center rounded-[22px] bg-(--m-bg) p-3">
          <img src={restaurant.menuLogoUrl ?? undefined} alt="" decoding="async" className="max-h-[120px] max-w-full object-contain" />
        </span>
      ) : (
        <p className={`mv-word mv-case mv-rise max-w-full [text-wrap:balance] ${wordmarkClass(restaurant.name, 'splash')}`}>
          {restaurant.name}
        </p>
      )}
      <svg aria-hidden viewBox="0 0 60 100" className="mv-rise mv-rise--2 mt-12 h-24 w-auto overflow-visible">
        <defs>
          <clipPath id="mv-glass-clip">
            <path d={GLASS} />
          </clipPath>
        </defs>
        <g clipPath="url(#mv-glass-clip)">
          <rect className="mv-glass-fill" x="0" y="0" width="60" height="100" fill="currentColor" />
        </g>
        <path d={GLASS} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}
