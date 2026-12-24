import type { HoursDay } from '@/lib/staff-panel-view';
import type { StaffCopy } from '../_lib/copy';

/** The punch card of the week, the same one the door stamps. */
export default function WeekCard({ t, days, total }: { t: StaffCopy; days: HoursDay[]; total: string }) {
  return (
    <section className="ms-card" aria-label={t.week}>
      <div className="flex items-baseline justify-between px-2.5 pb-1">
        <h2 className="sp-label">{t.week}</h2>
        {days.length > 0 && <p className="ms-time">{total}</p>}
      </div>
      {days.length === 0 ? (
        <p className="sp-quiet px-2.5 pb-2 pt-1">{t.nothingYet}</p>
      ) : (
        <div className="ms-rows" role="table" aria-label={t.week}>
          <div className="ms-row" data-head role="row">
            <span role="columnheader" aria-label={t.tabs.today} />
            <span role="columnheader">{t.inColumn}</span>
            <span role="columnheader">{t.outColumn}</span>
            <span role="columnheader" />
          </div>
          {[...days].reverse().map((day) => {
            const note = dayNote(t, day);
            return (
              <div key={day.day} className="ms-row" role="row" data-active={day.today || undefined}>
                <span role="rowheader">{day.short}</span>
                <span role="cell">{day.first ? <span className="ms-time">{day.first}</span> : null}</span>
                <span role="cell">{day.last ? <span className="ms-time">{day.last}</span> : day.today && day.first ? <span className="ms-slot" /> : null}</span>
                <span role="cell" className="ms-note" data-attention={note.attention || undefined}>
                  {note.text}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** What stands next to the times: the sum, or why there is none. */
export function dayNote(t: StaffCopy, day: HoursDay): { text: string | null; attention: boolean } {
  switch (day.state) {
    case 'missing_out':
      return { text: t.hours.noOut, attention: true };
    case 'absent':
      return { text: t.hours.noRecord, attention: true };
    case 'leave':
      return { text: t.plan.leave, attention: false };
    case 'sick':
      return { text: t.plan.sick, attention: false };
    case 'closed':
      return { text: day.total ?? t.plan.closed, attention: false };
    default:
      return { text: day.total, attention: false };
  }
}
