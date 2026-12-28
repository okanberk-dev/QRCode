import { locales, type Locale } from '@/lib/translations';

// Language of the customer review page (/r/[slug]).
//
// `?hl=` is the customer's own choice (the TR / EN buttons write it to the
// address, so a reload keeps it). Without one the browser's language decides;
// Turkish is the fallback.

export function parseReviewLocale(value: string | null | undefined): Locale | null {
  const short = value?.trim().toLowerCase().split('-')[0];
  return locales.find((locale) => locale === short) ?? null;
}

const FALLBACK_ERROR: Record<Locale, string> = {
  tr: 'Gönderilemedi. Lütfen biraz sonra tekrar dene.',
  en: 'Could not send it. Please try again shortly.',
};

const SUBMIT_ERRORS: Record<string, Record<Locale, string>> = {
  RATE_LIMIT_EXCEEDED: {
    tr: 'Kısa sürede çok fazla gönderim oldu. Lütfen biraz sonra tekrar dene.',
    en: 'Too many submissions in a short time. Please try again later.',
  },
  INVALID_EMAIL: {
    tr: 'E-posta adresi geçerli görünmüyor. Düzeltebilir ya da boş bırakabilirsin.',
    en: 'That email address does not look right. Fix it or leave it empty.',
  },
  RECAPTCHA_FAILED: {
    tr: 'Güvenlik kontrolü tamamlanamadı. Lütfen tekrar dene.',
    en: 'The security check did not finish. Please try again.',
  },
};

/** `POST /api/feedback` answers in Turkish; the page speaks the customer's language. */
export function submitErrorMessage(code: unknown, locale: Locale): string {
  const known = typeof code === 'string' ? SUBMIT_ERRORS[code] : undefined;
  return (known ?? FALLBACK_ERROR)[locale];
}
