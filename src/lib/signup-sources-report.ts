/**
 * "Kayıt kaynakları" table on /admin/analytics (İş zekası, CLAUDE.md §31.6):
 * owners who signed up in the window, grouped by `User.signupSource`, with
 * the same first-QR / first-rating definitions as the setup funnel
 * (src/lib/activation-funnel.ts) and paid owners. Top 10 sources, the rest
 * in "other". Pure: the DB loader is getBiSnapshot in src/lib/admin-bi.ts.
 */

export const SIGNUP_SOURCES_TOP = 10;

/** Owners without a recorded source (signed up before attribution existed). */
export const UNKNOWN_SOURCE_KEY = 'unknown';
export const OTHER_SOURCE_KEY = 'other';

export interface SignupSourceRow {
  /** `User.signupSource`, `unknown` or `other`. */
  source: string;
  signups: number;
  withQr: number;
  withRating: number;
  paid: number;
}

export function buildSignupSources(input: {
  owners: readonly { id: string; signupSource: string | null }[];
  restaurants: readonly { id: string; userId: string | null }[];
  qrRestaurantIds: Iterable<string>;
  feedbackRestaurantIds: Iterable<string>;
  paidOwnerIds: Iterable<string>;
  top?: number;
}): SignupSourceRow[] {
  const qr = new Set(input.qrRestaurantIds);
  const feedback = new Set(input.feedbackRestaurantIds);
  const paid = new Set(input.paidOwnerIds);
  const withQr = new Set<string>();
  const withRating = new Set<string>();
  for (const r of input.restaurants) {
    if (!r.userId) continue;
    if (qr.has(r.id)) withQr.add(r.userId);
    if (feedback.has(r.id)) withRating.add(r.userId);
  }

  const bySource = new Map<string, SignupSourceRow>();
  for (const o of input.owners) {
    const source = o.signupSource?.trim() || UNKNOWN_SOURCE_KEY;
    const row = bySource.get(source) ?? { source, signups: 0, withQr: 0, withRating: 0, paid: 0 };
    row.signups += 1;
    if (withQr.has(o.id)) row.withQr += 1;
    if (withRating.has(o.id)) row.withRating += 1;
    if (paid.has(o.id)) row.paid += 1;
    bySource.set(source, row);
  }

  const rows = [...bySource.values()].sort(
    (a, b) => b.signups - a.signups || b.paid - a.paid || a.source.localeCompare(b.source),
  );
  const top = input.top ?? SIGNUP_SOURCES_TOP;
  if (rows.length <= top) return rows;
  const rest = rows.slice(top);
  const other: SignupSourceRow = { source: OTHER_SOURCE_KEY, signups: 0, withQr: 0, withRating: 0, paid: 0 };
  for (const r of rest) {
    other.signups += r.signups;
    other.withQr += r.withQr;
    other.withRating += r.withRating;
    other.paid += r.paid;
  }
  return [...rows.slice(0, top), other];
}

const NAMED: Record<string, { tr: string; en: string }> = {
  [UNKNOWN_SOURCE_KEY]: { tr: 'Bilinmiyor', en: 'Unknown' },
  [OTHER_SOURCE_KEY]: { tr: 'Diğer', en: 'Other' },
  direct: { tr: 'Doğrudan', en: 'Direct' },
  'qr-generator': { tr: 'QR oluşturucu', en: 'QR generator' },
  blog: { tr: 'Blog', en: 'Blog' },
};

/** Row label: fixed names for our own keys, the source label itself otherwise. */
export function signupSourceLabel(source: string, locale: 'tr' | 'en'): string {
  return NAMED[source]?.[locale] ?? source;
}

/** Table and CSV column headings. */
export const SIGNUP_SOURCE_COLUMNS = {
  tr: { source: 'Kaynak', signups: 'Kayıt', withQr: 'QR oluşturan', withRating: 'İlk puanı alan', paid: 'Ücretli' },
  en: { source: 'Source', signups: 'Sign-ups', withQr: 'Created a QR', withRating: 'Got a first rating', paid: 'Paid' },
} as const;
