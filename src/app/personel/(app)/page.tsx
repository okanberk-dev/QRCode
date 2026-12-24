import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { durationText } from '@/lib/attendance';
import { isWorkplaceOpen, loadStaffToday } from '@/lib/staff-panel-data';
import type { TodayView } from '@/lib/staff-panel-view';
import { rangeWords } from '@/lib/staff-words';
import DayLine from '../_components/DayLine';
import DoorScanner from '../_components/DoorScanner';
import Seen from '../_components/Seen';
import Suggestions from '../_components/Suggestions';
import WeekCard from '../_components/WeekCard';
import { staffCopy, type StaffCopy } from '../_lib/copy';
import { readStaffLocale, readStaffPhone, requireStaff } from '../_lib/staff';

export async function generateMetadata(): Promise<Metadata> {
  const [me, locale] = await Promise.all([requireStaff(), readStaffLocale()]);
  const t = staffCopy(locale);
  return { title: { absolute: t.title(t.tabs.today, me.restaurant.name) } };
}

/** The big line and the sentence under it. */
function headline(t: StaffCopy, view: TodayView, locale: 'tr' | 'en'): { title: string; lead: string | null } {
  const [next] = view.next;
  const following = next ? t.nextIs(next.daysAway === 1 ? t.tomorrow : `${next.long} ${next.date}`, next.hours) : t.noNext;
  switch (view.kind) {
    case 'inside':
      return { title: t.today.inside, lead: `${t.since(view.since!)}${view.worked ? `: ${view.worked}` : ''}` };
    case 'ask':
      return { title: t.today.ask, lead: t.askLead(view.since!) };
    case 'done':
      return { title: view.worked ?? t.today.done, lead: view.until ? t.doneLead(view.since!, view.until) : null };
    case 'before':
      return { title: view.plan!, lead: view.startsIn === null ? t.today.before : t.startsIn(durationText(view.startsIn, locale)) };
    case 'started':
      return { title: t.today.started, lead: t.startedLead(view.plan!.split(' – ')[0]) };
    case 'missed':
      return { title: t.today.missed, lead: t.missedLead(view.plan!) };
    default:
      return { title: t.today[view.kind], lead: following };
  }
}

export default async function StaffTodayPage() {
  const [me, locale, { sessions }] = await Promise.all([requireStaff(), readStaffLocale(), readStaffPhone()]);
  const data = await loadStaffToday(me, locale);
  if (!data) notFound();
  const t = staffCopy(locale);
  const { view, answers, changed, unfinished, days, weekTotal } = data;
  const open = isWorkplaceOpen(me, data.settings);
  const { title, lead } = headline(t, view, locale);
  const working = view.kind === 'inside' || view.kind === 'ask';

  return (
    <>
      <div className="px-1 pb-5 pt-2">
        <p className="sp-quiet">{`${view.day.long}, ${view.day.date}`}</p>
        <h1 className="sp-title mt-1">{title}</h1>
        {lead && <p className="sp-quiet mt-2 max-w-[46ch] !text-[16px]">{lead}</p>}
      </div>

      <div className="sp-columns">
        <div>
          {(view.line || open) && (
            <section className="sp-card">
              {view.line && (
                <>
                  <DayLine line={view.line} label={[view.plan && t.planned(view.plan), lead].filter(Boolean).join('. ')} />
                  {view.plan && view.kind !== 'before' && <p className="mt-3 text-[15px]">{t.planned(view.plan)}</p>}
                </>
              )}
              {open && (
                <div className={view.line ? 'mt-5' : ''}>
                  <DoorScanner locale={locale} slugs={sessions.map((session) => session.restaurant.slug)} kind={working ? 'out' : 'in'} />
                  <p className="mt-3 text-center text-[13px] text-[var(--ms-muted)]">{t.scanHint}</p>
                </div>
              )}
            </section>
          )}
          {!open && <p className="ms-alert mt-3">{t.moduleOff(me.restaurant.name)}</p>}

          {answers.length > 0 && <Seen answers />}
          {answers.map((answer) => (
            <Link key={answer.id} href={answer.kind === 'time' ? `/personel/saatler?gun=${answer.from}` : '/personel/plan'} className="sp-note mt-3" data-tone={answer.status === 'approved' ? 'good' : undefined}>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-semibold leading-[1.3] tracking-[-0.01em]">{t.answers[answer.status === 'approved' ? 'approved' : 'declined'][answer.kind]}</span>
                <span className="sp-quiet block">{answer.answer ? `${rangeWords(answer, locale)}: ${answer.answer}` : rangeWords(answer, locale)}</span>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          ))}
          {changed.length > 0 && (
            <Link href="/personel/plan" className="sp-note mt-3" data-tone="good">
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-semibold leading-[1.3] tracking-[-0.01em]">{t.planChanged(changed.length)}</span>
                <span className="sp-quiet block">{t.seePlan}</span>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          )}
          {unfinished && (
            <Link href={`/personel/saatler?gun=${unfinished.day}&duzelt=1`} className="sp-note mt-3">
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-semibold leading-[1.3] tracking-[-0.01em]">{t.unfinishedTitle(unfinished.long)}</span>
                <span className="sp-quiet block">{t.unfinishedLead(unfinished.first!)}</span>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          )}
          <Suggestions locale={locale} password={!me.hasPassword ? 'none' : me.passwordGiven ? 'given' : 'own'} />
        </div>

        <div className="mt-3 min-[900px]:mt-0">
          <WeekCard t={t} days={days} total={weekTotal} />
          {view.next.length > 0 && (
            <section className="sp-card mt-3 !pb-3">
              <h2 className="sp-label">{t.nextShifts}</h2>
              <ul className="sp-list mt-1">
                {view.next.map((shift) => (
                  <li key={shift.day} className="flex min-h-[48px] items-center justify-between gap-3">
                    <span className="text-[15px]">{shift.daysAway === 1 ? t.tomorrow : `${shift.long}, ${shift.date}`}</span>
                    <span className="sp-hours !text-[15px]">{shift.hours}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
