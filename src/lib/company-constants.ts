import { SITE_URL } from '@/lib/site';

/**
 * Client-safe company constants (no DB access — safe to import from
 * 'use client' files). Server code that also needs the legal name/address
 * uses `getCompanyFacts()` from '@/lib/company-facts'.
 */

/** The only public mailbox (CLAUDE.md §19.1.2). */
export const SUPPORT_EMAIL = 'support@buaze.com';

/** The single published support promise (ContactFloat uses the same). */
export const SUPPORT_HOURS = {
  tr: 'Hafta içi 09:00–18:00 (TSİ). Genellikle bir iş günü içinde yanıt veriyoruz.',
  en: 'Weekdays 09:00–18:00 (Turkey time). We usually reply within one business day.',
} as const;

/** Stable @id of the Organization node in the locale layout's JSON-LD. */
export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
/** Stable @id of the WebSite node in the locale layout's JSON-LD. */
export const WEBSITE_ID = `${SITE_URL}/#website`;

/**
 * Trial / payment facts shown next to sign-up buttons (CLAUDE.md §44.2:
 * every payment opens one period, the card is never charged automatically).
 * One source so "İstediğiniz zaman iptal" style copy cannot drift back.
 */
export const TRIAL_FACTS = {
  tr: ['14 gün ücretsiz', 'Kredi kartı gerekmez', 'Otomatik çekim yok'],
  en: ['14-day free trial', 'No credit card required', 'No automatic charge'],
} as const;

/** TRIAL_FACTS as one sentence for the line under a sign-up button. */
export function trialFactsLine(locale: 'tr' | 'en'): string {
  return TRIAL_FACTS[locale]
    .map((fact, i) => (i === 0 ? fact : fact.charAt(0).toLocaleLowerCase(locale) + fact.slice(1)))
    .join(', ');
}
