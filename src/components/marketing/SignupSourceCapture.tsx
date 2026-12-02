'use client';

import { useEffect } from 'react';
import { readCookieConsent, type CookieConsentState } from '@/components/legal/cookie-consent-storage';
import {
  forgetFirstTouch,
  rememberFirstTouch,
  signupConsentAllows,
  touchFromLocation,
  type SignupTouch,
} from '@/lib/signup-source';

/**
 * First-touch sign-up attribution (CLAUDE.md §31.6). Renders nothing.
 *
 * On the first page of a visit (mount = full page load) it reads the utm
 * values, the external referrer's host and the landing path, and keeps them
 * in memory. They are written to localStorage only once the visitor has
 * given analytics or marketing cookie consent (now, or later in this visit
 * through the banner); without consent nothing is stored, and withdrawing it
 * deletes the stored touch. A stored touch younger than 30 days is never
 * overwritten (first touch wins).
 */
let firstTouch: SignupTouch | null = null;

export default function SignupSourceCapture() {
  useEffect(() => {
    if (!firstTouch) {
      firstTouch = touchFromLocation({
        search: window.location.search,
        pathname: window.location.pathname,
        referrer: document.referrer,
        ownHost: window.location.hostname,
      });
    }
    const touch = firstTouch;
    if (signupConsentAllows(readCookieConsent())) rememberFirstTouch(touch);

    function onConsentChanged(e: Event) {
      const detail = (e as CustomEvent<CookieConsentState>).detail ?? readCookieConsent();
      if (signupConsentAllows(detail)) rememberFirstTouch(touch);
      else forgetFirstTouch();
    }
    window.addEventListener('bz:cookie-consent-changed', onConsentChanged);
    return () => window.removeEventListener('bz:cookie-consent-changed', onConsentChanged);
  }, []);

  return null;
}
