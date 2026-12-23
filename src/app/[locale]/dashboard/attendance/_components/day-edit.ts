// The day dialog's arithmetic: what the two clock fields of a stay mean in
// minutes of its working day, and what has to be sent.
import { parseClock } from '@/lib/attendance';
import type { PanelDay, PanelShift } from '@/lib/attendance-panel';

const DAY = 24 * 60;

export interface StayDraft {
  /** Stable while editing. */
  key: string;
  id: string | null;
  start: string;
  end: string;
  note: string;
  removed: boolean;
  /** As stored; null = new. */
  stored: Pick<PanelShift, 'in' | 'out' | 'start' | 'end' | 'note'> | null;
}

export function draftOf(shift: PanelShift): StayDraft {
  return { key: shift.id, id: shift.id, start: shift.in, end: shift.out ?? '', note: shift.note ?? '', removed: false, stored: shift };
}

/** Minutes after midnight of the working day; a night shift may begin after midnight. */
export function startMinutes(draft: Pick<StayDraft, 'start' | 'stored'>, plan: PanelDay['plan']): number | null {
  const clock = parseClock(draft.start);
  if (clock === null) return null;
  if (draft.stored && draft.stored.in === draft.start) return draft.stored.start;
  if (plan) {
    // 00:30 on a 16:00 – 01:00 day is after midnight, not 15 hours early.
    if (plan.end > DAY && clock < plan.end - DAY && clock < plan.start - 4 * 60) return clock + DAY;
    // 23:45 before a shift that begins at midnight is the evening before.
    if (plan.start < 4 * 60 && clock >= 20 * 60 && clock > plan.end) return clock - DAY;
  }
  return clock;
}

/** The first time after `start` when the clock shows `end`; null = empty. */
export function endMinutes(draft: Pick<StayDraft, 'end'>, start: number): number | null {
  const clock = parseClock(draft.end);
  if (clock === null) return null;
  let end = clock;
  while (end <= start) end += DAY;
  while (end - DAY > start) end -= DAY;
  return end;
}

export function isChanged(draft: StayDraft): boolean {
  if (draft.removed) return draft.id !== null;
  if (!draft.stored) return true;
  return draft.start !== draft.stored.in || draft.end !== (draft.stored.out ?? '') || draft.note.trim() !== (draft.stored.note ?? '');
}

export type StayProblem = 'in' | 'out' | 'same';

/** `openAllowed`: today a stay may still be running. */
export function stayProblem(draft: StayDraft, openAllowed: boolean): StayProblem | null {
  if (draft.removed) return null;
  if (parseClock(draft.start) === null) return 'in';
  if (parseClock(draft.end) === null) {
    if (openAllowed) return null;
    // A forgotten way out stays as it is until somebody fills it in.
    return draft.stored && !draft.stored.out && !isChanged(draft) ? null : 'out';
  }
  return draft.start === draft.end ? 'same' : null;
}
