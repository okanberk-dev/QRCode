import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { InfoTip } from '@/components/ui';
import { PanoNumber } from '@/components/panel/pano/PanoNumber';
import type { ChangeText, ChangeTone } from '@/lib/feedback-metrics';

/**
 * The period's headline numbers (owner + admin analytics): one card with a
 * cell per number and hairlines between them, four across on desktop and two
 * by two on phones. Every cell reads the same: name, number with its change
 * beside it, then a grey line (give either `subtitle` or `changeNote`).
 */
export interface KpiSpec {
  label: string;
  value: string;
  /** Metric definition behind an ⓘ (CLAUDE.md §58). */
  info?: string;
  /** Period change from describeChange / describeRatingChange. */
  change?: ChangeText | null;
  /** Grey text after the pill: what the change compares with. */
  changeNote?: string;
  /** What the number is made of. */
  subtitle?: string;
}

const TONE_PILL: Record<ChangeTone, string> = { good: 'pn-change--up', bad: 'pn-change--down', neutral: 'pn-change--flat' };

function ChangePill({ change, isTr }: { change: ChangeText; isTr: boolean }) {
  // Direction from the arrow, colour from the tone (a shorter reply time is
  // down and good).
  return (
    <span className={`pn-change ${TONE_PILL[change.tone]}`}>
      {change.arrow === '↑' && <ArrowUpRight size={14} aria-hidden="true" />}
      {change.arrow === '↓' && <ArrowDownRight size={14} aria-hidden="true" />}
      {change.arrow && (
        <span className="sr-only">{change.arrow === '↑' ? (isTr ? 'Artış: ' : 'Up: ') : isTr ? 'Düşüş: ' : 'Down: '}</span>
      )}
      {change.text}
    </span>
  );
}

export function AnalyticsKpiGrid({
  kpis,
  isTr = true,
  label = isTr ? 'Dönem özeti' : 'Period summary',
}: {
  kpis: KpiSpec[];
  isTr?: boolean;
  /** What a screen reader calls the card. */
  label?: string;
}) {
  return (
    <section className="bz-card overflow-hidden p-0" aria-label={label}>
      {/* The 1px gaps over the line colour are the hairlines. */}
      <dl className="grid grid-cols-2 gap-px bg-pn-line lg:grid-cols-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="flex min-w-0 flex-col bg-white p-4 max-sm:bg-[#F6F6F6] sm:p-6">
            <dt className="flex min-h-[24px] items-center gap-1 text-[14px] text-pn-muted">
              <span className="min-w-0 leading-[1.3]">{kpi.label}</span>
              {kpi.info && <InfoTip text={kpi.info} label={kpi.label} isTr={isTr} />}
            </dt>
            <dd className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              {/* Whole number and decimal in one colour: in a rating the
                  decimal is the part that moves. */}
              <span className="pn-num text-[28px] leading-none text-pn-ink sm:text-[32px]">
                <PanoNumber value={kpi.value} locale={isTr ? 'tr' : 'en'} plain />
              </span>
              {kpi.change && <ChangePill change={kpi.change} isTr={isTr} />}
            </dd>
            {kpi.changeNote && <dd className="mt-2 text-[13px] leading-[1.45] text-pn-muted">{kpi.changeNote}</dd>}
            {kpi.subtitle && <dd className="mt-2 text-[13px] leading-[1.45] text-pn-muted">{kpi.subtitle}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}

export default AnalyticsKpiGrid;
