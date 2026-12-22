// "Buaze ile": what changed since the business started with Buaze
// (lib/since-buaze.ts builds the rows; only real, stored values). Server
// component: no state, rendered on the owner home.
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import type { SinceBuazeView } from '@/lib/since-buaze';

export default function SinceBuazeCard({ view, isTr }: { view: SinceBuazeView; isTr: boolean }) {
  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby="since-buaze-title">
      <h2 id="since-buaze-title" className="pn-card-title pt-1 text-pn-ink">
        {isTr ? 'Buaze ile' : 'With Buaze'}
      </h2>
      {view.since && <p className="mt-1 text-[13px] text-[#737373]">{view.since}</p>}
      <ul className="pn-list mt-3">
        {view.rows.map((row) => (
          <li key={row.key} className="pn-list-row !min-h-[68px]">
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium leading-snug text-pn-ink">{row.label}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-[#737373]">{row.sub}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1.5">
              <span className="pn-num text-[20px] leading-none text-pn-ink">{row.value}</span>
              {row.change && (
                <span className={`pn-change pn-change--${row.change.tone}`}>
                  {row.change.tone === 'up' && <ArrowUpRight size={13} aria-hidden="true" />}
                  {row.change.tone === 'down' && <ArrowDownRight size={13} aria-hidden="true" />}
                  {row.change.text}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
