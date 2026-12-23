'use client';

// One person's day: every stay with its two times, days off, what stands out.
// Nothing is saved until "Kaydet"; then deletions go first, so a corrected
// time never collides with a record that is about to go.
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { Modal, PulseSelect } from '@/components/ui';
import { ATTENDANCE_LIMITS, clockText, type LeaveKind } from '@/lib/attendance';
import { shiftDayKey } from '@/lib/period-window';
import type { PanelDay, PanelLocale } from '@/lib/attendance-panel';
import { AttendanceRequestError, attendanceErrorText, attendanceRequest, serverAnswers } from './attendance-client';
import { ClockField } from './ClockField';
import { COPY, dayLongText, dayNotes, howText } from './attendance-copy';
import { draftOf, endMinutes, isChanged, startMinutes, stayProblem, type StayDraft } from './day-edit';
import { Choices } from './setup-kit';

interface Props {
  locale: PanelLocale;
  restaurantId: string;
  staffId: string;
  name: string;
  archived: boolean;
  day: PanelDay;
  today: string;
  /** Open with an empty record to fill in. */
  addFirst: boolean;
  /** Why the dialog was opened again with other times. */
  notice: string | null;
  /** The records are not the ones shown here any more; the dialog waits to be opened again. */
  onOutdated: (text: string) => void;
  onClose: () => void;
}

type Kind = LeaveKind | 'none';

const hasCode = (err: unknown, ...codes: string[]) => err instanceof AttendanceRequestError && codes.includes(err.code);

/** An added record nobody typed anything into is not a change and not a mistake. */
const isBlank = (stay: StayDraft) => stay.id === null && !stay.start && !stay.end && !stay.note.trim();

export default function DayDialog({ locale, restaurantId, staffId, name, archived, day, today, addFirst, notice, onOutdated, onClose }: Props) {
  const t = COPY[locale];
  const router = useRouter();
  const newKeys = useRef(0);
  const emptyStay = (): StayDraft => ({ key: `new-${(newKeys.current += 1)}`, id: null, start: '', end: '', note: '', removed: false, stored: null });
  const [stays, setStays] = useState<StayDraft[]>(() => [...day.shifts.map(draftOf), ...(addFirst ? [emptyStay()] : [])]);
  const [storedKind, setStoredKind] = useState<Kind>(day.leave ?? 'none');
  const [kind, setKind] = useState<Kind>(day.leave ?? 'none');
  const [until, setUntil] = useState(day.day);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Closes once the page behind shows the saved day, so opening it again
  // right away never shows the old one.
  const [saved, setSaved] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (saved && !refreshing) close.current();
  }, [saved, refreshing]);

  // Tomorrow's shift can have begun tonight: then its records are there.
  const future = day.day > today && day.shifts.length === 0;
  // Last night's shift can still be running, with or without a scan.
  const openAllowed = day.day >= today || day.state === 'inside' || day.state === 'late';
  const kindChanged = kind !== storedKind;
  const changed = kindChanged || stays.some((stay) => isChanged(stay) && !isBlank(stay));
  const problems = new Map(stays.map((stay) => [stay.key, isBlank(stay) ? null : stayProblem(stay, openAllowed)]));
  const notes = dayNotes(day, locale);
  const lastDays = useMemo(
    () =>
      Array.from({ length: ATTENDANCE_LIMITS.leaveDaysMax }, (_, i) => {
        const value = shiftDayKey(day.day, i);
        return { value, label: dayLongText(value, locale) };
      }),
    [day.day, locale],
  );

  const patch = (key: string, next: Partial<StayDraft>) => setStays((all) => all.map((stay) => (stay.key === key ? { ...stay, ...next } : stay)));
  const remove = (stay: StayDraft) =>
    stay.id === null ? setStays((all) => all.filter((other) => other.key !== stay.key)) : patch(stay.key, { removed: true });

  const saveStay = async (stay: StayDraft) => {
    const start = startMinutes(stay, day.plan) ?? 0;
    const end = endMinutes(stay, start);
    const note = stay.note.trim() || null;
    const seen = stay.stored && { start: stay.stored.start, end: stay.stored.end };
    const { id } = await attendanceRequest<{ id: string }>(restaurantId, 'shifts', {
      method: 'POST',
      body: { staffId, shiftId: stay.id, day: day.day, start, end, note, seen },
    });
    // Saved ones are not sent twice when a later one is refused.
    patch(stay.key, { id, stored: { in: stay.start, out: stay.end || null, start, end, note } });
  };

  const save = async () => {
    setChecked(true);
    if (saving || [...problems.values()].some(Boolean)) return;
    setSaving(true);
    setError(null);
    let written = false;
    try {
      for (const stay of stays.filter((s) => s.removed && s.id)) {
        await attendanceRequest(restaurantId, `shifts/${stay.id}`, { method: 'DELETE' });
        written = true;
        setStays((all) => all.filter((other) => other.key !== stay.key));
      }
      let left = stays.filter((s) => !s.removed && isChanged(s) && !isBlank(s));
      while (left.length > 0) {
        // One that moves into the old time of the next is refused until the next has moved too.
        const refused: { stay: StayDraft; err: unknown }[] = [];
        for (const stay of left) {
          try {
            await saveStay(stay);
            written = true;
          } catch (err) {
            if (!hasCode(err, 'OVERLAP')) throw err;
            refused.push({ stay, err });
          }
        }
        if (refused.length === left.length) throw refused[0].err;
        left = refused.map(({ stay }) => stay);
      }
      if (kindChanged) {
        await attendanceRequest(restaurantId, 'leave', {
          method: 'POST',
          body: { staffIds: [staffId], from: day.day, to: until, kind: kind === 'none' ? null : kind },
        });
        setStoredKind(kind);
      }
      setSaved(true);
      startRefresh(() => router.refresh());
    } catch (err) {
      // Changed or deleted by somebody else in the meantime.
      if (hasCode(err, 'CHANGED', 'NOT_FOUND')) return onOutdated(attendanceErrorText(new AttendanceRequestError('CHANGED'), locale));
      setError(attendanceErrorText(err, locale));
      setSaving(false);
      if (written && (await serverAnswers())) router.refresh();
    }
  };

  return (
    <Modal
      title={`${name}, ${dayLongText(day.day, locale)}`}
      onClose={() => {
        // What is being saved cannot be called off any more.
        if (!saving) onClose();
      }}
      size={560}
      closeGuard={() => changed && !saving}
      closeConfirm={{ title: t.discardTitle, body: t.discardBody, confirm: t.discard, cancel: t.keep }}
      footer={
        <>
          <button type="button" className="bz-btn max-sm:flex-1 max-sm:justify-center" onClick={onClose} disabled={saving}>
            {t.cancel}
          </button>
          <button
            type="button"
            className="bz-btn-primary max-sm:flex-1 max-sm:justify-center"
            onClick={() => void save()}
            disabled={!changed || saving}
            aria-busy={saving || undefined}
          >
            {saving && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
            {t.save}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {notice && !saved && (
          <p role="status" className="rounded-[14px] bg-[#FFF4D6] px-4 py-3 text-[14px] leading-[1.45] text-pn-ink">
            {notice}
          </p>
        )}
        <div className="space-y-1 text-[14px] leading-[1.5]">
          <p className="tabular-nums text-[#525252]">{day.plan ? t.plannedHours(day.plan.text) : day.holiday ? t.onHoliday : t.notPlanned}</p>
          {notes.map((note) => (
            <p key={note.text} className={note.alert ? 'text-[#D92D20]' : 'text-[#525252]'}>
              {note.text}
            </p>
          ))}
        </div>

        {!archived && (
          <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
            <Choices<Kind>
              label={t.dayKind}
              value={kind}
              onChange={setKind}
              disabled={saving}
              options={[
                { value: 'none', label: day.plan ? t.workday : day.holiday ? t.holiday : t.freeDay },
                { value: 'leave', label: t.leave },
                { value: 'sick', label: t.sick },
              ]}
            />
            {kindChanged && (
              // Also for the way back: a holiday entered in one go is taken back in one go.
              // Days with their weekday; the browser's own date field follows its own language.
              <div className="flex items-center gap-2.5 text-[14px] text-[#525252] max-sm:w-full">
                <span aria-hidden="true" className="shrink-0">
                  {t.leaveUntil}
                </span>
                <PulseSelect value={until} onChange={setUntil} options={lastDays} ariaLabel={t.leaveUntil} className="min-w-0 flex-1 sm:w-[190px]" />
              </div>
            )}
          </div>
        )}

        {/* Whoever is off has no times to fill in, unless some are there. */}
        {!future && (kind === 'none' || stays.length > 0) && (
          <div className="space-y-2.5">
            {stays.length === 0 && <p className="text-[14px] text-[#737373]">{t.noStays}</p>}
            {stays.map((stay) => {
              const shift = day.shifts.find((s) => s.id === stay.key);
              if (stay.removed) {
                return (
                  <div key={stay.key} className="flex items-center justify-between gap-3 rounded-[18px] bg-pn-canvas py-2 pl-4 pr-2 text-[14px] text-[#525252]">
                    <span className="tabular-nums">{t.removed(`${stay.start} – ${stay.end || '…'}`)}</span>
                    <button type="button" className="bz-btn bz-btn-sm !bg-white" onClick={() => patch(stay.key, { removed: false })}>
                      {t.undo}
                    </button>
                  </div>
                );
              }
              const start = startMinutes(stay, day.plan);
              const end = start === null ? null : endMinutes(stay, start);
              const problem = checked ? problems.get(stay.key) : null;
              const problemText = problem === 'in' ? t.inNeeded : problem === 'out' ? t.outNeeded : problem === 'same' ? t.sameTimes : null;
              return (
                <fieldset key={stay.key} disabled={saving} className="min-w-0 rounded-[18px] bg-pn-canvas p-4" aria-label={`${t.in} ${stay.start}, ${t.out} ${stay.end}`}>
                  <div className="flex items-end gap-2.5">
                    <TimeField
                      label={t.in}
                      placeholder={t.clockHint}
                      hint={start === null ? null : start >= 1440 ? t.nextDay : start < 0 ? t.dayBefore : null}
                      value={stay.start}
                      invalid={problem === 'in' || problem === 'same'}
                      autoFocus={stay.id === null}
                      onChange={(value) => patch(stay.key, { start: value })}
                    />
                    <TimeField
                      label={t.out}
                      placeholder={t.clockHint}
                      hint={end !== null && end >= 1440 ? t.nextDay : null}
                      value={stay.end}
                      invalid={problem === 'out' || problem === 'same'}
                      onChange={(value) => patch(stay.key, { end: value })}
                    />
                    <button
                      type="button"
                      className="ml-auto inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#737373] transition-colors hover:bg-white hover:text-[#D92D20] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
                      onClick={() => remove(stay)}
                      aria-label={`${t.remove}: ${stay.start ? clockText(start ?? 0) : ''} ${stay.end}`.trim()}
                      title={t.remove}
                    >
                      <Trash2 size={17} aria-hidden="true" />
                    </button>
                  </div>
                  {problemText && (
                    <p role="alert" className="mt-2 text-[13px] text-[#D92D20]">
                      {problemText}
                    </p>
                  )}
                  {openAllowed && !stay.end && !problemText && <p className="mt-2 text-[13px] text-[#737373]">{t.stillIn}</p>}
                  {shift && <p className="mt-2 text-[13px] leading-[1.45] text-[#737373]">{howText(shift, locale)}</p>}
                  <input
                    className="bz-input mt-3 w-full"
                    value={stay.note}
                    maxLength={ATTENDANCE_LIMITS.noteMax}
                    aria-label={t.note}
                    placeholder={t.noteOptional}
                    onChange={(event) => patch(stay.key, { note: event.target.value })}
                  />
                </fieldset>
              );
            })}
            <button type="button" className="bz-btn" disabled={saving} onClick={() => setStays((all) => [...all, emptyStay()])}>
              <Plus size={16} aria-hidden="true" />
              {t.addStay}
            </button>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-[14px] bg-[#FDECEC] px-4 py-3 text-[14px] leading-[1.45] text-[#D92D20]">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

function TimeField({
  label,
  placeholder,
  hint,
  value,
  invalid,
  autoFocus = false,
  onChange,
}: {
  label: string;
  /** An empty time is a missing one here, not an invitation to 09:00. */
  placeholder: string;
  hint: string | null;
  value: string;
  invalid: boolean;
  /** The owner just asked for this empty record: start typing at once. */
  autoFocus?: boolean;
  onChange: (value: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (autoFocus) box.current?.querySelector('input')?.focus();
  }, [autoFocus]);
  return (
    <div ref={box} className="min-w-0 flex-1 sm:max-w-[132px]">
      <p aria-hidden="true" className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px] text-[#525252]">
        {label}
        {hint && <span className="text-[12px] text-[#737373]">{hint}</span>}
      </p>
      <ClockField
        value={value}
        onChange={onChange}
        label={hint ? `${label}, ${hint}` : label}
        invalid={invalid}
        placeholder={placeholder}
        wide
        live
      />
    </div>
  );
}
