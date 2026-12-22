import { lastDaysWindow } from '@/lib/period-window';
import { resolveDisplayTimeZone } from '@/lib/timezone';

/**
 * Periods of a survey's results tab, shared by the numbers on screen and the
 * table the owner downloads: whole days in the business's time zone, today
 * included.
 */
const RANGE_DAYS = { '7d': 7, '30d': 30, '90d': 90 } as const;
export type SurveyRange = keyof typeof RANGE_DAYS | 'all';

export function parseSurveyRange(raw: string | null, fallback: SurveyRange): SurveyRange {
  return raw === 'all' || (raw !== null && raw in RANGE_DAYS) ? (raw as SurveyRange) : fallback;
}

/** First moment of the period; null for "Tümü". */
export function surveyRangeStart(range: SurveyRange, now: Date = new Date()): Date | null {
  return range === 'all' ? null : lastDaysWindow(RANGE_DAYS[range], now, resolveDisplayTimeZone()).start;
}
