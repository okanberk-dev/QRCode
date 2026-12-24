import type { DayLine as Line } from '@/lib/staff-panel-view';

/** The day as a line: hatched what was planned, black what was worked, lime where they are now. */
export default function DayLine({ line, label }: { line: Line; label: string }) {
  return (
    <div>
      <div className="sp-line" role="img" aria-label={label}>
        {line.plan && <span className="sp-line-plan" style={{ left: `${line.plan.left}%`, width: `${line.plan.width}%` }} />}
        {line.worked.map((stay) => (
          <span key={stay.left} className="sp-line-work" data-open={stay.open || undefined} style={{ left: `${stay.left}%`, width: `${stay.width}%` }} />
        ))}
        {line.now !== null && !line.worked.some((stay) => stay.open) && <span className="sp-line-now" style={{ left: `${line.now}%` }} />}
      </div>
      <div className="mt-2 flex justify-between text-[13px] text-[var(--ms-muted)]" aria-hidden="true">
        <span className="ms-time !text-[13px]">{line.from}</span>
        <span className="ms-time !text-[13px]">{line.to}</span>
      </div>
    </div>
  );
}
