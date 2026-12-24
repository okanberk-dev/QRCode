import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requestDays } from '@/lib/staff-request-rules';
import { PLAN_AHEAD_WEEKS, PLAN_WEEKS, loadStaffPlan } from '@/lib/staff-panel-data';
import PlanView from '../../_components/PlanView';
import Seen from '../../_components/Seen';
import { staffCopy } from '../../_lib/copy';
import { readStaffLocale, requireStaff } from '../../_lib/staff';

const LAST_PAGE = PLAN_AHEAD_WEEKS / PLAN_WEEKS;

export async function generateMetadata(): Promise<Metadata> {
  const [me, locale] = await Promise.all([requireStaff(), readStaffLocale()]);
  const t = staffCopy(locale);
  return { title: { absolute: t.title(t.tabs.plan, me.restaurant.name) } };
}

export default async function StaffPlanPage({ searchParams }: { searchParams: Promise<{ sayfa?: string | string[] }> }) {
  const [me, locale, query] = await Promise.all([requireStaff(), readStaffLocale(), searchParams]);
  const page = Math.min(LAST_PAGE, Math.max(0, Math.trunc(Number(query.sayfa)) || 0));
  const data = await loadStaffPlan(me, locale, page);
  if (!data) notFound();
  const { weeks, requests, today, canAsk, person } = data;
  return (
    <>
      <Seen plan answers />
      <PlanView
        locale={locale}
        weeks={weeks}
        requests={requests}
        today={today}
        canAsk={canAsk}
        leaveDays={requestDays('leave', today, person.startedOn)}
        sickDays={requestDays('sick', today, person.startedOn)}
        page={page}
        lastPage={LAST_PAGE}
      />
    </>
  );
}
