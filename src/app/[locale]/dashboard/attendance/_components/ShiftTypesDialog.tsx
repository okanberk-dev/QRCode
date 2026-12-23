'use client';

// The ready shifts of the plan: a name and two times each.
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2 } from 'lucide-react';
import { Modal } from '@/components/ui';
import { ATTENDANCE_LIMITS, clockText, type ShiftType } from '@/lib/attendance';
import type { PanelLocale } from '@/lib/attendance-panel';
import { attendanceErrorText, attendanceRequest } from './attendance-client';
import { ClockField } from './ClockField';
import { planCopy } from './plan-copy';
import { BusyButton } from './setup-kit';
import { readClock } from './setup-text';

interface Draft {
  key: number;
  name: string;
  start: string;
  end: string;
}

/** Times to begin with: two shifts that meet in the afternoon, then the night. */
const USUAL: readonly [string, string][] = [
  ['08:00', '16:00'],
  ['16:00', '00:00'],
  ['00:00', '08:00'],
];

export default function ShiftTypesDialog({
  locale,
  restaurantId,
  shiftTypes,
  onClose,
}: {
  locale: PanelLocale;
  restaurantId: string;
  shiftTypes: ShiftType[];
  onClose: () => void;
}) {
  const t = planCopy(locale);
  const router = useRouter();
  const keys = useRef(0);
  const next = (index: number): Draft => {
    const [start, end] = USUAL[index] ?? ['', ''];
    return { key: (keys.current += 1), name: t.suggestions[index] ?? '', start, end };
  };
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    shiftTypes.length > 0
      ? shiftTypes.map(({ name, start, end }) => ({ key: (keys.current += 1), name, start: clockText(start), end: clockText(end) }))
      : [next(0), next(1)],
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const close = useRef(onClose);
  close.current = onClose;
  // Closes once the page behind knows the shifts.
  useEffect(() => {
    if (saved && !refreshing) close.current();
  }, [saved, refreshing]);

  const patch = (key: number, change: Partial<Draft>) => {
    setError(null);
    setDrafts((all) => all.map((draft) => (draft.key === key ? { ...draft, ...change } : draft)));
  };
  const save = async () => {
    const types = drafts.map(({ name, start, end }) => ({ name: name.trim(), start: readClock(start), end: readClock(end) }));
    if (types.some(({ name, start, end }) => !name || start === null || end === null || start === end)) return setError(t.shiftIncomplete);
    setSaving(true);
    setError(null);
    try {
      await attendanceRequest(restaurantId, 'settings', { method: 'PUT', body: { shiftTypes: types } });
      setSaved(true);
      startRefresh(() => router.refresh());
    } catch (err) {
      setError(attendanceErrorText(err, locale));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={t.shiftsTitle}
      onClose={onClose}
      size={520}
      footer={
        <div className="flex gap-2 max-sm:w-full sm:justify-end">
          <button type="button" className="bz-btn max-sm:flex-1 max-sm:justify-center" onClick={onClose}>
            {t.cancel}
          </button>
          <BusyButton className="bz-btn-primary inline-flex items-center justify-center max-sm:flex-1" busy={saving} onClick={() => void save()}>
            {t.save}
          </BusyButton>
        </div>
      }
    >
      <p className="-mt-1 mb-4 text-[14px] leading-[1.5] text-[#737373]">{t.shiftsLead}</p>
      <fieldset disabled={saving} className="space-y-2">
        {drafts.map((draft) => (
          <div key={draft.key} className="flex flex-wrap items-center gap-2 rounded-[16px] bg-pn-canvas p-2.5">
            <input
              type="text"
              value={draft.name}
              maxLength={ATTENDANCE_LIMITS.shiftNameMax}
              placeholder={t.shiftNamePlaceholder}
              aria-label={t.shiftName}
              onChange={(event) => patch(draft.key, { name: event.target.value })}
              className="bz-input !h-11 min-w-0 flex-1 basis-[140px] text-[16px] sm:text-[14px]"
            />
            <span className="flex items-center gap-1.5">
              <ClockField label={`${draft.name || t.shiftName}, ${t.from}`} value={draft.start} onChange={(start) => patch(draft.key, { start })} />
              <span aria-hidden="true" className="text-[#737373]">
                –
              </span>
              <ClockField label={`${draft.name || t.shiftName}, ${t.to}`} value={draft.end} onChange={(end) => patch(draft.key, { end })} />
            </span>
            <button
              type="button"
              aria-label={t.removeShift(draft.name || t.shiftName)}
              onClick={() => setDrafts((all) => all.filter((other) => other.key !== draft.key))}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#737373] transition-colors hover:bg-white hover:text-[#B42318] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
            >
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </div>
        ))}
        {drafts.length < ATTENDANCE_LIMITS.shiftTypesMax && (
          <button type="button" className="bz-btn" onClick={() => setDrafts((all) => [...all, next(all.length)])}>
            <Plus size={16} aria-hidden="true" />
            {t.oneMore}
          </button>
        )}
      </fieldset>
      {error && (
        <p role="alert" className="mt-3 text-[13px] text-[#D92D20]">
          {error}
        </p>
      )}
      {shiftTypes.length > 0 && <p className="mt-3 text-[13px] leading-[1.5] text-[#737373]">{t.shiftsNote}</p>}
    </Modal>
  );
}
