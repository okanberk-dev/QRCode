'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { splashRemainingMs } from '../splash-timing';

/** How long a splash stays before it fades (every design uses the same clock). */
export const SPLASH_MS = 3000;
export const SPLASH_OUT_MS = 280;
export const SPLASH_TOTAL_MS = SPLASH_MS + SPLASH_OUT_MS;
/** Keyframes name of the fade-out (globals.css; reduced motion turns it off). */
export const SPLASH_OUT_ANIMATION = 'bzm-splash-out';
/** Inline style every splash root carries: the CSS fade hides it even without JavaScript. */
export const SPLASH_OUT_STYLE = {
  animation: `${SPLASH_OUT_ANIMATION} ${SPLASH_OUT_MS}ms cubic-bezier(.2,.8,.2,1) ${SPLASH_MS}ms forwards`,
} as const;

/**
 * `onDone` follows the CSS fade, not the mount: the SSR splash's animation
 * started at first paint, so after a slow hydration only the rest of it is
 * waited for (and nothing, if it already ended). Until `onDone` the menu
 * canvas is inert, so a late `onDone` would leave a visible menu untappable.
 * Under prefers-reduced-motion the splash is hidden by CSS and `onDone` fires
 * at once.
 */
export function useSplashDone(rootRef: RefObject<HTMLElement | null>, onDone: () => void): void {
  const doneRef = useRef(false);
  useEffect(() => {
    const el = rootRef.current;
    const finish = () => {
      if (doneRef.current) return;
      doneRef.current = true;
      onDone();
    };
    const reduceMotion =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || !el) {
      finish();
      return;
    }
    const anim = typeof el.getAnimations === 'function'
      ? el.getAnimations().find((a) => (a as CSSAnimation).animationName === SPLASH_OUT_ANIMATION)
      : undefined;
    const remaining = splashRemainingMs({
      totalMs: SPLASH_TOTAL_MS,
      playState: anim?.playState ?? null,
      currentTime: anim ? anim.currentTime : null,
      hidden: window.getComputedStyle(el).visibility === 'hidden',
    });
    if (remaining === 0) {
      finish();
      return;
    }
    const onEnd = (e: AnimationEvent) => {
      if (e.target === el && e.animationName === SPLASH_OUT_ANIMATION) finish();
    };
    el.addEventListener('animationend', onEnd);
    // Safety net in case `animationend` never fires (tab in the background).
    const t = window.setTimeout(finish, remaining);
    return () => {
      el.removeEventListener('animationend', onEnd);
      window.clearTimeout(t);
    };
  }, [rootRef, onDone]);
}
