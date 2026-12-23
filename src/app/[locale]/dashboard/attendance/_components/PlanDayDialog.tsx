'use client';

// One day of one person: a ready shift, other hours, off, or the usual hours.
import { useId, useState } from 'react';
import { Modal } from '@/components/ui';
import { clockText, type ShiftType } from '@/lib/attendance';
import type { PanelLocale, PlanDay, PlanHours } from '@/lib/attendance-panel';
import { dayLongText } from './attendance-copy';
import { ClockField } from './ClockField';
import { planCopy, planHoursText } from './plan-copy';
import { samePlan } from './plan-edits';
import { readClock } from './setup-text';

type Choice = number | 'usual' | 'off' | 'other';

export default function PlanDayDialog({
  locale,
  name,
  day,
  set,
  shiftTypes,
  onSave,
  onClose,
}: {
  locale: PanelLocale;
  name: string;
  day: PlanDay;
  set: PlanHours | null;
  shiftTypes: ShiftType[];
  onSave: (hours: PlanHours | null) => void;
  onClose: () => void;
}) {
  const t = planCopy(locale);
  const group = useId();
  const [choice, setChoice] = useState<Choice>(() => {
    if (set === null) return 'usual';
    if (set === 'off') return 'off';
    const type = shiftTypes.findIndex((s) => samePlan([s.start, s.end], set));
    return type < 0 ? 'other' : type;
  });
  // Other hours begin with the ones of the day, so one number is often enough.
  const known = set && set !== 'off' ? set : day.usual !== 'off' ? day.usual : ([540, 1080] as const);
  const [from, setFrom] = useState(clockText(known[0]));
  const [to, setTo] = useState(clockText(known[1]));
  const [bad, setBad] = useState(false);

  const save = () => {
    if (choice === 'usual') return onSave(null);
    if (choice === 'off') return onSave('off');
    if (typeof choice === 'number') return onSave([shiftTypes[choice].start, shiftTypes[choice].end]);
    const start = readClock(from);
    const end = readClock(to);
    if (start === null || end === null || start === end) return setBad(true);
    onSave([start, end]);
  };
  const row = (value: Choice, label: string, hours: string | null) => (
    <label
      key={String(value)}
      className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-[16px] px-4 text-[14px] transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-pn-accent ${
        choice === value ? 'bg-pn-accent-soft' : 'bg-pn-canvas hover:bg-[#EDEDED]'
      }`}
    >
      <input type="radio" name={group} checked={choice === value} onChange={() => setChoice(value)} className="h-4 w-4 shrink-0 accent-[#111110]" />
      <span className="min-w-0 flex-1 font-medium text-pn-ink">{label}</span>
      {hours && <span className="shrink-0 tabular-nums text-[#737373]">{hours}</span>}
    </label>
  );

  return (
    <Modal
      title={name}
      onClose={onClose}
      size={440}
      footer={
        <div className="flex gap-2 max-sm:w-full sm:justify-end">
          <button type="button" className="bz-btn max-sm:flex-1 max-sm:justify-center" onClick={onClose}>
            {t.cancel}
          </button>
          <button type="button" className="bz-btn-primary max-sm:flex-1 max-sm:justify-center" onClick={save}>
            {t.save}
          </button>
        </div>
      }
    >
      <p className="-mt-1 mb-4 text-[14px] text-[#737373]">{dayLongText(day.day, locale)}</p>
      <div role="radiogroup" aria-label={dayLongText(day.day, locale)} className="space-y-1.5">
        {row('usual', t.usual, planHoursText(day.usual, locale))}
        {shiftTypes.map((type, index) => row(index, type.name, `${clockText(type.start)} – ${clockText(type.end)}`))}
        {row('off', t.off, null)}
        {row('other', t.other, null)}
      </div>
      {choice === 'other' && (
        <div className="mt-3 flex items-end gap-3">
          {([
            [t.from, from, setFrom],
            [t.to, to, setTo],
          ] as const).map(([label, value, onChange]) => (
            <div key={label} className="flex-1">
              <p className="mb-1.5 text-[13px] text-[#525252]">{label}</p>
              <ClockField
                wide
                label={label}
                value={value}
                invalid={bad && readClock(value) === null}
                onChange={(next) => {
                  setBad(false);
                  onChange(next);
                }}
              />
            </div>
          ))}
        </div>
      )}
      {bad && (
        <p role="alert" className="mt-2 text-[13px] text-[#D92D20]">
          {t.badTimes}
        </p>
      )}
    </Modal>
  );
}
