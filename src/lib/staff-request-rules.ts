/**
 * What staff can ask for in their panel (CLAUDE.md §69): days off, sick days,
 * a corrected time. Which days fit, for the form, the API and the owner's
 * list alike. Pure and client-safe.
 */
import { daysBetween, isDayKey } from '@/lib/attendance';
import { shiftDayKey } from '@/lib/period-window';

export const REQUEST_KINDS = ['leave', 'sick', 'time'] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];

export type RequestStatus = 'open' | 'approved' | 'declined' | 'withdrawn';

export const REQUEST_LIMITS = {
  noteMax: 200,
  answerMax: 200,
  /** Days of one request. */
  daysMax: 60,
  /** Waiting for an answer at the same time. */
  openMax: 10,
  /** Days off can be asked for this far ahead. */
  aheadDays: 365,
  /** A sick note arrives a few days late. */
  sickBackDays: 14,
  /** Times can be put right this far back. */
  timeBackDays: 31,
} as const;

export interface RequestDays {
  from: string;
  to: string;
}

/** The first and the last day that can be chosen. */
export function requestDays(kind: RequestKind, today: string, startedOn: string): { min: string; max: string } {
  const back = { leave: 0, sick: REQUEST_LIMITS.sickBackDays, time: REQUEST_LIMITS.timeBackDays }[kind];
  const earliest = shiftDayKey(today, -back);
  return {
    min: earliest < startedOn && startedOn <= today ? startedOn : earliest,
    max: kind === 'time' ? today : shiftDayKey(today, REQUEST_LIMITS.aheadDays),
  };
}

export interface NewRequest extends RequestDays {
  kind: RequestKind;
  /** The record a `time` request is about; null = one that is missing. */
  shiftId: string | null;
  start: number | null;
  end: number | null;
  note: string | null;
}

export type RequestIssue = 'BAD_DAY' | 'TOO_LONG' | 'BAD_TIMES';

/** Minutes of a working day: from the evening before to the end of the next day. */
const isWorkMinute = (value: number | null): boolean => value !== null && Number.isInteger(value) && value >= -1440 && value < 2880;

export function requestIssue(request: NewRequest, today: string, startedOn: string): RequestIssue | null {
  const { kind, from, to, start, end } = request;
  const { min, max } = requestDays(kind, today, startedOn);
  if (!isDayKey(from) || !isDayKey(to) || from > to || from < min || to > max) return 'BAD_DAY';
  if (kind !== 'time') return daysBetween(from, to).length > REQUEST_LIMITS.daysMax ? 'TOO_LONG' : null;
  if (from !== to) return 'BAD_DAY';
  // Still at work today: when they leave is not known yet.
  if (!isWorkMinute(start) || (end === null ? from !== today : !isWorkMinute(end) || end === start)) return 'BAD_TIMES';
  return null;
}

/** A request as both panels show it. */
export interface RequestView extends NewRequest {
  id: string;
  status: RequestStatus;
  answer: string | null;
  /** The day it was sent. */
  sentOn: string;
}

/** What the business sees: whose it is, and what is on record now. */
export interface OpenRequestView extends RequestView {
  staffId: string;
  name: string;
  title: string | null;
  /** The record a `time` request would change, as it is now. */
  recorded: { start: number; end: number | null } | null;
}
