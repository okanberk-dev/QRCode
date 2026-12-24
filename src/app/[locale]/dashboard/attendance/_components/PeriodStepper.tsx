'use client';

import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { AttendanceTab, PanelLocale, ReportView } from '@/lib/attendance-panel';
import { COPY, periodText } from './attendance-copy';
import { attendanceHref } from './attendance-url';

const ARROW =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent sm:h-9 sm:w-9';

type Period = Pick<ReportView, 'period' | 'from' | 'to' | 'next'> & { previous: string | null };

/** "‹ 21 – 27 Aralık ›": the period before and after; ahead as far as days off can be marked. */
export default function PeriodStepper({ locale, restaurantId, view, tab = 'report' }: { locale: PanelLocale; restaurantId: string; view: Period; tab?: AttendanceTab }) {
  const t = COPY[locale];
  const href = (day: string) => attendanceHref(locale, restaurantId, { tab, period: view.period, day });
  return (
    <div className="flex items-center justify-between rounded-full bg-white p-1 max-sm:w-full max-sm:bg-pn-canvas [.bz-card_&]:bg-pn-canvas" role="group" aria-label={t.periodLabel}>
      {view.previous ? (
        <Link href={href(view.previous)} scroll={false} className={`${ARROW} text-pn-ink hover:bg-[#EDEDED]`} aria-label={t.previous}>
          <ChevronLeft size={18} aria-hidden="true" />
        </Link>
      ) : (
        <span className={`${ARROW} text-[#C4C4C4]`} aria-hidden="true">
          <ChevronLeft size={18} />
        </span>
      )}
      <span className="min-w-[132px] whitespace-nowrap px-1 text-center text-[14px] font-medium tabular-nums" aria-live="polite">
        {periodText(view, locale)}
      </span>
      {view.next ? (
        <Link href={href(view.next)} scroll={false} className={`${ARROW} text-pn-ink hover:bg-[#EDEDED]`} aria-label={t.next}>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
      ) : (
        <span className={`${ARROW} text-[#C4C4C4]`} aria-hidden="true">
          <ChevronRight size={18} />
        </span>
      )}
    </div>
  );
}
