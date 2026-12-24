// QR point report (panel QR page): per QR label, how many people scanned it
// and how many of them gave a rating. Pure and client-safe; the route
// (`/api/restaurants/[id]/qr/performance`) feeds it the grouped counts.
//
// A "point" is the QR label the owner gave the code (a table, the
// counter, a takeaway bag…). QR codes without a label, the business's
// review link and the website widget share one bucket (`label: null`).
//
// Counting rules (stated on the card):
//   - a scan is one visit of /r/<slug>; the same phone re-opening the same
//     QR within 30 minutes counts once (the review page dedupes);
//   - a rating is every star rating left from that label, redirect events
//     included (CLAUDE.md §58);
//   - "puan verme oranı" = ratings / scans, capped at 100 %.

export type QrPerformanceLocale = 'tr' | 'en';

export const QR_PERFORMANCE_DAYS = [7, 30, 90] as const;
export type QrPerformanceDays = (typeof QR_PERFORMANCE_DAYS)[number];

export function parseQrPerformanceDays(value: unknown): QrPerformanceDays {
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : NaN;
  return (QR_PERFORMANCE_DAYS as readonly number[]).includes(n) ? (n as QrPerformanceDays) : 30;
}

/** Grouped counts the route reads (one entry per label, `null` = unlabelled). */
export interface QrPerformanceInput {
  scans: Array<{ label: string | null; count: number; lastAt: Date | string | null }>;
  ratings: Array<{ label: string | null; count: number; avg: number | null }>;
  redirects: Array<{ label: string | null; count: number }>;
  lows: Array<{ label: string | null; count: number }>;
  /** Labels of the QR codes created in the panel (so an unscanned one shows). */
  createdLabels: Array<string | null>;
}

export interface QrPointRow {
  label: string | null;
  scans: number;
  ratings: number;
  redirects: number;
  /** Private feedback (the low-rating form): ratings that were not redirects. */
  privateFeedback: number;
  lowRatings: number;
  /** One decimal, null without ratings. */
  avgRating: number | null;
  /** 0..1, null without scans. */
  conversion: number | null;
  lastScanAt: string | null;
  /** A QR code with this label exists in the panel. */
  hasQr: boolean;
}

export interface QrPerformanceTotals {
  scans: number;
  ratings: number;
  redirects: number;
  privateFeedback: number;
  lowRatings: number;
  avgRating: number | null;
  conversion: number | null;
}

export type QrInsight =
  | { kind: 'unscanned'; labels: Array<string | null> }
  | { kind: 'top'; label: string | null; scans: number }
  | { kind: 'low_conversion'; label: string | null; conversion: number; scans: number }
  | { kind: 'low_rating'; label: string | null; avgRating: number; ratings: number };

export interface QrPerformance {
  rows: QrPointRow[];
  totals: QrPerformanceTotals;
  insights: QrInsight[];
}

/** Same normalisation as the scan recorder and the feedback form (trim, ≤32). */
export function normalizeQrLabel(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().slice(0, 32);
  return trimmed ? trimmed : null;
}

const KEY_NONE = '\u0000none';
const keyOf = (label: string | null) => (label === null ? KEY_NONE : label);

const round1 = (n: number) => Math.round(n * 10) / 10;

function ratio(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.min(1, part / whole);
}

/** Thresholds of the insight lines (kept here so they are testable). */
export const QR_INSIGHT_RULES = {
  /** A label needs this many scans before a low conversion is called out. */
  lowConversionMinScans: 20,
  lowConversionMax: 0.15,
  lowRatingMinRatings: 5,
  lowRatingMax: 3.5,
  maxUnscannedListed: 3,
} as const;

export function buildQrPerformance(input: QrPerformanceInput): QrPerformance {
  const rows = new Map<string, QrPointRow>();
  const row = (raw: string | null | undefined): QrPointRow => {
    const label = normalizeQrLabel(raw ?? null);
    const key = keyOf(label);
    let r = rows.get(key);
    if (!r) {
      r = {
        label,
        scans: 0,
        ratings: 0,
        redirects: 0,
        privateFeedback: 0,
        lowRatings: 0,
        avgRating: null,
        conversion: null,
        lastScanAt: null,
        hasQr: false,
      };
      rows.set(key, r);
    }
    return r;
  };

  // Two raw labels can normalise to one ("3" and " 3"): weighted average.
  const ratingSums = new Map<string, number>();

  for (const s of input.scans) {
    const r = row(s.label);
    r.scans += Math.max(0, s.count);
    const at = s.lastAt ? new Date(s.lastAt) : null;
    if (at && !Number.isNaN(at.getTime())) {
      if (!r.lastScanAt || at.toISOString() > r.lastScanAt) r.lastScanAt = at.toISOString();
    }
  }
  for (const g of input.ratings) {
    const r = row(g.label);
    const count = Math.max(0, g.count);
    r.ratings += count;
    if (g.avg !== null && Number.isFinite(g.avg) && count > 0) {
      const key = keyOf(r.label);
      ratingSums.set(key, (ratingSums.get(key) ?? 0) + g.avg * count);
    }
  }
  for (const g of input.redirects) row(g.label).redirects += Math.max(0, g.count);
  for (const g of input.lows) row(g.label).lowRatings += Math.max(0, g.count);
  for (const label of input.createdLabels) row(label).hasQr = true;

  let totalRatingSum = 0;
  for (const r of rows.values()) {
    const sum = ratingSums.get(keyOf(r.label));
    r.avgRating = r.ratings > 0 && sum !== undefined ? round1(sum / r.ratings) : null;
    if (sum !== undefined) totalRatingSum += sum;
    r.privateFeedback = Math.max(0, r.ratings - r.redirects);
    r.conversion = ratio(r.ratings, r.scans);
  }

  const list = [...rows.values()].sort(
    (a, b) =>
      b.scans - a.scans ||
      b.ratings - a.ratings ||
      // Labelled points before the unlabelled bucket, then A→Z (natural order).
      (a.label === null ? 1 : 0) - (b.label === null ? 1 : 0) ||
      (a.label ?? '').localeCompare(b.label ?? '', 'tr', { numeric: true }),
  );

  const totals: QrPerformanceTotals = {
    scans: 0,
    ratings: 0,
    redirects: 0,
    privateFeedback: 0,
    lowRatings: 0,
    avgRating: null,
    conversion: null,
  };
  for (const r of list) {
    totals.scans += r.scans;
    totals.ratings += r.ratings;
    totals.redirects += r.redirects;
    totals.privateFeedback += r.privateFeedback;
    totals.lowRatings += r.lowRatings;
  }
  totals.avgRating = totals.ratings > 0 ? round1(totalRatingSum / totals.ratings) : null;
  totals.conversion = ratio(totals.ratings, totals.scans);

  return { rows: list, totals, insights: qrInsights(list) };
}

function qrInsights(rows: QrPointRow[]): QrInsight[] {
  const out: QrInsight[] = [];
  const unscanned = rows.filter((r) => r.hasQr && r.label !== null && r.scans === 0).map((r) => r.label);
  if (unscanned.length > 0) out.push({ kind: 'unscanned', labels: unscanned });

  const scanned = rows.filter((r) => r.scans > 0);
  if (scanned.length >= 2) out.push({ kind: 'top', label: scanned[0].label, scans: scanned[0].scans });

  const lowConv = rows
    .filter(
      (r) =>
        r.scans >= QR_INSIGHT_RULES.lowConversionMinScans &&
        r.conversion !== null &&
        r.conversion < QR_INSIGHT_RULES.lowConversionMax,
    )
    .sort((a, b) => (a.conversion ?? 0) - (b.conversion ?? 0))[0];
  if (lowConv && lowConv.conversion !== null) {
    out.push({ kind: 'low_conversion', label: lowConv.label, conversion: lowConv.conversion, scans: lowConv.scans });
  }

  const lowRating = rows
    .filter(
      (r) =>
        r.ratings >= QR_INSIGHT_RULES.lowRatingMinRatings &&
        r.avgRating !== null &&
        r.avgRating <= QR_INSIGHT_RULES.lowRatingMax,
    )
    .sort((a, b) => (a.avgRating ?? 0) - (b.avgRating ?? 0))[0];
  if (lowRating && lowRating.avgRating !== null) {
    out.push({ kind: 'low_rating', label: lowRating.label, avgRating: lowRating.avgRating, ratings: lowRating.ratings });
  }
  return out;
}

// ─── the QR page's one list: codes + their numbers ───────────────────────

/** General code first, then labels the way people count them (2 before 10). */
export function compareQrLabels(a: string | null, b: string | null): number {
  if (a === null || b === null) return (a === null ? 0 : 1) - (b === null ? 0 : 1);
  return a.localeCompare(b, 'tr', { numeric: true });
}

/** The fields of a saved QR code the list needs. */
export interface QrListItem {
  restaurantId: string;
  tableNumber: string | null;
  createdAt: string;
}

export interface QrListRow<T extends QrListItem> {
  item: T;
  /** Numbers of this code's label; null while they load or without a report. */
  stats: QrPointRow | null;
  /**
   * The label's numbers are already on a row above: two codes with one label
   * (one per platform) are counted together, so they are shown once.
   */
  countedAbove: boolean;
}

/**
 * Joins the saved QR codes with the report by label. Most scanned first,
 * newest first among equals. `rest` holds labels that have scans or ratings
 * but no saved code (deleted from the list, or only the review link was
 * used), so no number goes missing.
 */
export function attachQrStats<T extends QrListItem>(
  items: T[],
  reports: Record<string, Pick<QrPerformance, 'rows'> | undefined>,
): { rows: QrListRow<T>[]; rest: Array<{ restaurantId: string; stats: QrPointRow }> } {
  const byKey = new Map<string, QrPointRow>();
  const key = (restaurantId: string, label: string | null) => `${restaurantId}\u0000${keyOf(label)}`;
  for (const [restaurantId, report] of Object.entries(reports)) {
    for (const r of report?.rows ?? []) byKey.set(key(restaurantId, r.label), r);
  }
  const sorted = items
    .map((item) => ({ item, k: key(item.restaurantId, normalizeQrLabel(item.tableNumber)) }))
    .sort((a, b) => {
      const sa = byKey.get(a.k);
      const sb = byKey.get(b.k);
      const byNumbers = (sb?.scans ?? 0) - (sa?.scans ?? 0) || (sb?.ratings ?? 0) - (sa?.ratings ?? 0);
      if (byNumbers !== 0) return byNumbers;
      // Same numbers: codes of one label stay together, otherwise newest first.
      if (a.k !== b.k && ((sa?.scans ?? 0) > 0 || (sa?.ratings ?? 0) > 0)) return a.k < b.k ? -1 : 1;
      // A row of tables made in one go shares its time: Masa 2 before Masa 10.
      return b.item.createdAt.localeCompare(a.item.createdAt) || compareQrLabels(a.item.tableNumber, b.item.tableNumber);
    });
  const seen = new Set<string>();
  const rows = sorted.map(({ item, k }) => {
    const stats = byKey.get(k) ?? null;
    const countedAbove = stats !== null && seen.has(k);
    seen.add(k);
    return { item, stats, countedAbove };
  });
  const rest: Array<{ restaurantId: string; stats: QrPointRow }> = [];
  for (const [restaurantId, report] of Object.entries(reports)) {
    for (const r of report?.rows ?? []) {
      if (!seen.has(key(restaurantId, r.label)) && (r.scans > 0 || r.ratings > 0)) rest.push({ restaurantId, stats: r });
    }
  }
  return { rows, rest };
}

/** Totals over several businesses ("Tüm işletmeler"). */
export function sumQrTotals(list: QrPerformanceTotals[]): QrPerformanceTotals {
  const out: QrPerformanceTotals = {
    scans: 0,
    ratings: 0,
    redirects: 0,
    privateFeedback: 0,
    lowRatings: 0,
    avgRating: null,
    conversion: null,
  };
  let sum = 0;
  let rated = 0;
  for (const t of list) {
    out.scans += t.scans;
    out.ratings += t.ratings;
    out.redirects += t.redirects;
    out.privateFeedback += t.privateFeedback;
    out.lowRatings += t.lowRatings;
    if (t.avgRating !== null) {
      sum += t.avgRating * t.ratings;
      rated += t.ratings;
    }
  }
  out.avgRating = rated > 0 ? round1(sum / rated) : null;
  out.conversion = ratio(out.ratings, out.scans);
  return out;
}

// ─── copy ────────────────────────────────────────────────────────────────

/** "Masa 3" for a numeric label, the label itself otherwise. */
export function qrPointLabel(label: string | null, locale: QrPerformanceLocale): string {
  if (label === null) return locale === 'tr' ? 'Etiketsiz QR ve bağlantı' : 'Unlabelled QR and link';
  if (/^\d{1,4}$/.test(label)) return locale === 'tr' ? `Masa ${label}` : `Table ${label}`;
  return label;
}

/** The QR point one rating came from ("Masa 4", "Kasa"); null for the business link. */
export function feedbackPointText(tableNumber: string | null | undefined, locale: QrPerformanceLocale): string | null {
  const label = normalizeQrLabel(tableNumber);
  return label ? qrPointLabel(label, locale) : null;
}

export function formatQrPercent(value: number | null, locale: QrPerformanceLocale): string {
  if (value === null) return '—';
  const pct = Math.round(value * 100);
  return locale === 'tr' ? `%${pct}` : `${pct}%`;
}

export function formatQrRating(value: number | null, locale: QrPerformanceLocale): string {
  if (value === null) return '—';
  return value.toLocaleString(locale === 'tr' ? 'tr-TR' : 'en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

/** "%37'si": the ending follows how the number is read aloud (iki → 'si, kırk → 'ı). */
export function percentOfText(percent: number): string {
  const n = Math.round(percent);
  const ones = ['', "'i", "'si", "'ü", "'ü", "'i", "'sı", "'si", "'i", "'u"];
  const tens = ['', "'u", "'si", "'u", "'ı", "'si", "'ı", "'i", "'i", "'ı"];
  const end = n === 0 ? "'ı" : n % 10 ? ones[n % 10] : n % 100 ? tens[(n % 100) / 10] : "'ü";
  return `%${n}${end}`;
}

/** The period in one line: "322 okutma, 118 puan, %37'si puan verdi". */
export function qrTotalsText(totals: Pick<QrPerformanceTotals, 'scans' | 'ratings' | 'conversion'>, locale: QrPerformanceLocale): string {
  const tr = locale === 'tr';
  const n = (value: number) => value.toLocaleString(tr ? 'tr-TR' : 'en-US');
  const parts = tr
    ? [`${n(totals.scans)} okutma`, `${n(totals.ratings)} puan`]
    : [`${n(totals.scans)} ${totals.scans === 1 ? 'scan' : 'scans'}`, `${n(totals.ratings)} ${totals.ratings === 1 ? 'rating' : 'ratings'}`];
  if (totals.conversion !== null && totals.scans > 0) {
    const pct = Math.round(totals.conversion * 100);
    parts.push(tr ? `${percentOfText(pct)} puan verdi` : `${pct}% left a rating`);
  }
  return parts.join(', ');
}

function listLabels(labels: Array<string | null>, locale: QrPerformanceLocale): string {
  const shown = labels.slice(0, QR_INSIGHT_RULES.maxUnscannedListed).map((l) => qrPointLabel(l, locale));
  const rest = labels.length - shown.length;
  const joined = shown.join(', ');
  if (rest <= 0) return joined;
  return locale === 'tr' ? `${joined} ve ${rest} QR daha` : `${joined} and ${rest} more`;
}

/** One plain sentence per insight (TR / EN). */
export function qrInsightText(insight: QrInsight, locale: QrPerformanceLocale): string {
  const tr = locale === 'tr';
  switch (insight.kind) {
    case 'unscanned': {
      const names = listLabels(insight.labels, locale);
      const one = insight.labels.length === 1;
      return tr
        ? `${names} bu dönemde hiç okutulmadı. ${one ? 'QR yerinde mi, görünüyor mu' : 'Bu QR’lar yerinde mi, görünüyor mu'} kontrol edin.`
        : `${names} ${one ? 'was' : 'were'} not scanned in this period. Check that ${one ? 'it is' : 'they are'} in place and easy to see.`;
    }
    case 'top':
      return tr
        ? `En çok okutulan nokta ${qrPointLabel(insight.label, locale)} (${insight.scans} okutma).`
        : `The most scanned point is ${qrPointLabel(insight.label, locale)} (${insight.scans} scans).`;
    case 'low_conversion':
      return tr
        ? `${qrPointLabel(insight.label, locale)} çok okutuluyor ama puan verme oranı düşük (${formatQrPercent(insight.conversion, locale)}). Kartın üzerindeki yazıyı ya da QR’ın yerini değiştirmeyi deneyin.`
        : `${qrPointLabel(insight.label, locale)} is scanned often, but only ${formatQrPercent(insight.conversion, locale)} of those people rate. Try new wording on the card or a new spot for the QR.`;
    case 'low_rating':
      return tr
        ? `${qrPointLabel(insight.label, locale)} noktasından gelen puanlar düşük (ortalama ${formatQrRating(insight.avgRating, locale)}, ${insight.ratings} puan). O bölümdeki deneyime bakın.`
        : `Ratings from ${qrPointLabel(insight.label, locale)} are low (average ${formatQrRating(insight.avgRating, locale)}, ${insight.ratings} ratings). Look at the experience in that area.`;
  }
}
