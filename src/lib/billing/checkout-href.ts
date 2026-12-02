// Client-safe: one builder for every card-checkout link (CLAUDE.md §44, §15.2).

export interface CheckoutHrefParams {
  planId: string;
  cycle: 'monthly' | 'yearly';
  locale: 'tr' | 'en';
  /** Extra businesses; written only when > 0. */
  extra?: number;
  /** Add-on module keys; written only when non-empty (comma-joined). */
  modules?: readonly string[];
  /** True = the review page (card-storage flag on), false = the hand-off route. */
  review?: boolean;
}

/**
 * review false → /api/billing/paynkolay/checkout?planId=..&cycle=..&locale=..[&extra=N][&modules=a,b]
 * review true  → /billing/{locale}/checkout?planId=..&cycle=..[&extra=N][&modules=a,b]
 * A link that renews or extends the current period must carry the owner's
 * current extras and add-ons, otherwise the renewal silently drops them.
 */
export function paynkolayCheckoutHref(p: CheckoutHrefParams): string {
  const qs = new URLSearchParams();
  qs.set('planId', p.planId);
  qs.set('cycle', p.cycle === 'yearly' ? 'yearly' : 'monthly');
  if (!p.review) qs.set('locale', p.locale === 'en' ? 'en' : 'tr');
  if (p.extra && Number.isInteger(p.extra) && p.extra > 0) qs.set('extra', String(p.extra));
  const modules = (p.modules ?? []).filter((m) => typeof m === 'string' && /^[A-Za-z]+$/.test(m));
  // Keys are plain letters; keep the comma readable (no %2C).
  const tail = modules.length > 0 ? `&modules=${modules.join(',')}` : '';
  const locale = p.locale === 'en' ? 'en' : 'tr';
  return p.review
    ? `/billing/${locale}/checkout?${qs.toString()}${tail}`
    : `/api/billing/paynkolay/checkout?${qs.toString()}${tail}`;
}
