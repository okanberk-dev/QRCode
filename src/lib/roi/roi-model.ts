/**
 * ROI calculator model — pure, dependency-free, shared by the /roi calculator
 * (client) and the report pipeline (/api/roi/save → e-mail + PDF).
 *
 * Honest by construction (marketing spec D9): every number comes from the
 * visitor's own inputs. The defaults are only starting values the visitor is
 * told to replace; they are not Buaze customer data or research. The model
 * values one thing that Buaze measurably changes — the time spent writing
 * replies (Pulse AI drafts) — and compares it with the plan price. It does
 * NOT model rating changes, ranking, revenue from extra reviews or anything
 * about low ratings staying off public platforms.
 *
 * Currency follows the page locale (`roiCurrency`): Turkish lira on the
 * Turkish page (card payments are taken in TL, CLAUDE.md §44) and USD on the
 * English page. Every money value in `RoiInputs` / `RoiResult` is in that
 * currency; nothing is converted.
 */

export type RoiLocale = 'tr' | 'en';
export type RoiCurrency = 'TRY' | 'USD';

/** TL on the Turkish page, USD on the English page. */
export function roiCurrency(locale: RoiLocale): RoiCurrency {
  return locale === 'en' ? 'USD' : 'TRY';
}

export interface RoiInputs {
  /** Customers served per month. */
  monthlyCustomers: number;
  /** Share of customers who scan the QR code and leave a rating (%). */
  ratingRatePct: number;
  /** Share of ratings you want to answer (%). */
  replySharePct: number;
  /** Minutes to write a reply from scratch. */
  minutesManual: number;
  /** Minutes to review and send a Pulse AI draft. */
  minutesWithDraft: number;
  /** Cost of one working hour, in the report currency (`roiCurrency`). */
  hourlyCost: number;
  /** Monthly Buaze price in the report currency; null when no plan is selected. */
  planMonthly: number | null;
}

export interface RoiResult {
  ratingsPerMonth: number;
  repliesPerMonth: number;
  /** Hours per month writing every reply by hand. */
  hoursManual: number;
  /** Hours per month for the same replies with Pulse AI drafts. */
  hoursWithDrafts: number;
  hoursSaved: number;
  /** Monthly value of the hours saved, in the report currency. */
  timeValue: number;
  planMonthly: number | null;
  /** timeValue − plan price per month; null without a plan price. */
  monthlyDifference: number | null;
  yearlyDifference: number | null;
  /** Share of ratings you answer today (= replySharePct). */
  coverageNowPct: number;
  /** Share you could answer with drafts in the time you spend today. */
  coverageSameTimePct: number;
}

export const ROI_LIMITS = {
  monthlyCustomers: { min: 100, max: 20000, step: 100 },
  ratingRatePct: { min: 1, max: 30, step: 1 },
  replySharePct: { min: 10, max: 100, step: 5 },
  minutesManual: { min: 1, max: 20, step: 1 },
  minutesWithDraft: { min: 1, max: 20, step: 1 },
  planMonthly: { min: 0, max: 100000, step: 1 },
} as const;

/** Hourly cost slider range per currency (TL needs a much wider range than USD). */
export const ROI_HOURLY_LIMITS: Record<RoiCurrency, { min: number; max: number; step: number }> = {
  TRY: { min: 50, max: 2000, step: 10 },
  USD: { min: 1, max: 100, step: 1 },
};

/**
 * Starting values shown in the calculator; the visitor replaces them. The
 * hourly cost is a round starting point in the page currency (250 TL on the
 * Turkish page, $20 on the English page), not a statistic.
 */
export const ROI_DEFAULTS: Record<RoiLocale, Omit<RoiInputs, 'planMonthly'>> = {
  tr: {
    monthlyCustomers: 1500,
    ratingRatePct: 5,
    replySharePct: 40,
    minutesManual: 5,
    minutesWithDraft: 2,
    hourlyCost: 250,
  },
  en: {
    monthlyCustomers: 1500,
    ratingRatePct: 5,
    replySharePct: 40,
    minutesManual: 5,
    minutesWithDraft: 2,
    hourlyCost: 20,
  },
};

export const ROI_SECTORS = ['restaurant', 'cafe', 'hotel', 'clinic', 'other'] as const;
export type RoiSector = (typeof ROI_SECTORS)[number];

export const ROI_SECTOR_LABELS: Record<RoiLocale, Record<RoiSector, string>> = {
  tr: { restaurant: 'Restoran', cafe: 'Kafe', hotel: 'Otel', clinic: 'Klinik', other: 'Diğer' },
  en: { restaurant: 'Restaurant', cafe: 'Cafe', hotel: 'Hotel', clinic: 'Clinic', other: 'Other' },
};

export function isRoiSector(value: unknown): value is RoiSector {
  return typeof value === 'string' && (ROI_SECTORS as readonly string[]).includes(value);
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Coerce untrusted input (form state, request body) into valid inputs:
 * out-of-range values are clamped, garbage falls back to the defaults, and
 * the draft time can never exceed the manual time. Money values are read in
 * the locale's currency; the old USD-only keys (`hourlyCostUsd`,
 * `planMonthlyUsd`) are ignored on purpose, so a stale page can never pass a
 * dollar amount as lira.
 */
export function normalizeRoiInputs(
  raw: Partial<Record<keyof RoiInputs, unknown>>,
  locale: RoiLocale = 'tr',
): RoiInputs {
  const d = ROI_DEFAULTS[locale];
  const L = ROI_LIMITS;
  const H = ROI_HOURLY_LIMITS[roiCurrency(locale)];
  const minutesManual = Math.round(clampNumber(raw.minutesManual, L.minutesManual.min, L.minutesManual.max, d.minutesManual));
  const minutesWithDraft = Math.min(
    minutesManual,
    Math.round(clampNumber(raw.minutesWithDraft, L.minutesWithDraft.min, L.minutesWithDraft.max, d.minutesWithDraft)),
  );
  const planRaw = raw.planMonthly;
  const planMonthly =
    planRaw === null || planRaw === undefined || planRaw === ''
      ? null
      : Math.round(clampNumber(planRaw, L.planMonthly.min, L.planMonthly.max, NaN) * 100) / 100;
  return {
    monthlyCustomers: Math.round(
      clampNumber(raw.monthlyCustomers, L.monthlyCustomers.min, L.monthlyCustomers.max, d.monthlyCustomers),
    ),
    ratingRatePct: clampNumber(raw.ratingRatePct, L.ratingRatePct.min, L.ratingRatePct.max, d.ratingRatePct),
    replySharePct: clampNumber(raw.replySharePct, L.replySharePct.min, L.replySharePct.max, d.replySharePct),
    minutesManual,
    minutesWithDraft,
    hourlyCost: clampNumber(raw.hourlyCost, H.min, H.max, d.hourlyCost),
    planMonthly: planMonthly !== null && Number.isFinite(planMonthly) ? planMonthly : null,
  };
}

export function computeRoi(inputs: RoiInputs): RoiResult {
  const ratingsPerMonth = Math.round((inputs.monthlyCustomers * inputs.ratingRatePct) / 100);
  const repliesPerMonth = Math.round((ratingsPerMonth * inputs.replySharePct) / 100);
  const minutesManualTotal = repliesPerMonth * inputs.minutesManual;
  const minutesDraftTotal = repliesPerMonth * inputs.minutesWithDraft;
  const hoursManual = round1(minutesManualTotal / 60);
  const hoursWithDrafts = round1(minutesDraftTotal / 60);
  const hoursSaved = round1(Math.max(0, minutesManualTotal - minutesDraftTotal) / 60);
  const timeValue = Math.round(hoursSaved * inputs.hourlyCost);
  const plan = inputs.planMonthly;
  const monthlyDifference = plan === null ? null : Math.round(timeValue - plan);
  const yearlyDifference = monthlyDifference === null ? null : monthlyDifference * 12;

  const coverageNowPct = Math.round(inputs.replySharePct);
  // Replies you could send with drafts in the minutes you spend today.
  const repliesSameTime =
    inputs.minutesWithDraft > 0 ? Math.floor(minutesManualTotal / inputs.minutesWithDraft) : repliesPerMonth;
  const coverageSameTimePct =
    ratingsPerMonth > 0 ? Math.min(100, Math.round((repliesSameTime / ratingsPerMonth) * 100)) : coverageNowPct;

  return {
    ratingsPerMonth,
    repliesPerMonth,
    hoursManual,
    hoursWithDrafts,
    hoursSaved,
    timeValue,
    planMonthly: plan,
    monthlyDifference,
    yearlyDifference,
    coverageNowPct,
    coverageSameTimePct: Math.max(coverageNowPct, coverageSameTimePct),
  };
}

/**
 * Whole-unit money in the page currency: "₺1.250" / "−₺40" on the Turkish
 * page, "$1,250" / "−$40" on the English page. `signed` adds "+" to positive
 * values (differences). The minus is U+2212 (the PDF font has it, and ₺).
 */
export function formatRoiMoney(value: number, locale: RoiLocale, opts: { signed?: boolean } = {}): string {
  const rounded = Math.round(value);
  const currency = roiCurrency(locale);
  const abs = Math.abs(rounded).toLocaleString(currency === 'TRY' ? 'tr-TR' : 'en-US');
  const symbol = currency === 'TRY' ? '₺' : '$';
  if (rounded < 0) return `−${symbol}${abs}`;
  if (opts.signed && rounded > 0) return `+${symbol}${abs}`;
  return `${symbol}${abs}`;
}

/** "3,5" (TR) / "3.5" (EN). */
export function formatHours(value: number, locale: RoiLocale): string {
  return value.toLocaleString(locale === 'tr' ? 'tr-TR' : 'en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });
}
