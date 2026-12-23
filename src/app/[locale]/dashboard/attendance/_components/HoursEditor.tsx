'use client';

import { APSwitch } from '@/components/ui';
import type { PanelLocale } from '@/lib/attendance-panel';
import { ClockField } from './ClockField';
import { WEEKDAYS, copyMonday, dayIssue, endsNextDay, type DayDraft } from './setup-text';
import { setupCopy } from './setup-copy';

/** Seven rows: open or not, from, to. The caller keeps the draft and saves it. */
export function HoursEditor({
  locale,
  value,
  onChange,
  onGrey = false,
}: {
  locale: PanelLocale;
  value: readonly DayDraft[];
  onChange: (next: DayDraft[]) => void;
  /** Inside a grey box (from 640px) the grey button would disappear. */
  onGrey?: boolean;
}) {
  const t = setupCopy(locale);
  const change = (index: number, patch: Partial<DayDraft>) => onChange(value.map((day, i) => (i === index ? { ...day, ...patch } : day)));
  const monday = value[0];
  const canCopy = monday.open && dayIssue(monday) === null && value.some((day) => day.start !== monday.start || day.end !== monday.end);

  return (
    <div>
      <ul className="pn-list">
        {value.map((day, index) => {
          const name = WEEKDAYS[locale][index];
          const issue = dayIssue(day);
          return (
            <li key={name} className="py-1">
              <div className="flex min-h-[44px] items-center gap-2">
                {/* The day's name switches it too: a thumb-sized target. */}
                <APSwitch
                  size="sm"
                  checked={day.open}
                  onChange={(open) => change(index, { open })}
                  ariaLabel={t.dayOpen(name)}
                  label={<span className={day.open ? '' : 'font-normal text-[#737373]'}>{name}</span>}
                  className="min-h-[44px] min-w-0 flex-1"
                />
                {day.open ? (
                  <span className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                    <ClockField value={day.start} onChange={(start) => change(index, { start })} label={t.dayStart(name)} invalid={issue !== null} />
                    <span aria-hidden="true" className="text-[#737373]">
                      –
                    </span>
                    <ClockField value={day.end} onChange={(end) => change(index, { end })} label={t.dayEnd(name)} invalid={issue !== null} />
                  </span>
                ) : (
                  <span className="text-[14px] text-[#737373]">{t.dayClosed}</span>
                )}
              </div>
              {issue ? (
                <p role="alert" className="pb-1 text-right text-[13px] text-[#D92D20]">
                  {t.dayIssue[issue]}
                </p>
              ) : (
                day.open && endsNextDay(day) && <p className="pb-1 text-right text-[13px] text-[#737373]">{t.nextDay}</p>
              )}
            </li>
          );
        })}
      </ul>
      {canCopy && (
        <button type="button" className={`bz-btn mt-2 ${onGrey ? 'sm:!bg-white' : ''}`} onClick={() => onChange(copyMonday(value))}>
          {t.copyMonday}
        </button>
      )}
    </div>
  );
}
