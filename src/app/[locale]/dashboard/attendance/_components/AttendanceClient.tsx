'use client';

// Frame of the staff hours page (CLAUDE.md §68): header, tabs, the one notice
// that matters most and the dialogs opened from more than one place. The data
// comes from the server; after a save the page is asked for again, so nothing
// here keeps its own copy of a record.
import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Clock, Download } from 'lucide-react';
import { AlertBanner, EmptyState, PageHeader, Tabs } from '@/components/ui';
import { useActiveBusinessSelection } from '@/components/audits/useActiveBusinessSelection';
import PlanLockedNotice from '@/components/dashboard/plan/PlanLockedNotice';
import ModuleTrialNote from '@/components/dashboard/plan/ModuleTrialNote';
import { ATTENDANCE_TABS, type AttendancePageData, type AttendanceTab, type PanelDay, type PanelLocale } from '@/lib/attendance-panel';
import AddStaffDialog from './AddStaffDialog';
import DoorPosterDialog from './DoorPosterDialog';
import SettingsTab from './SettingsTab';
import SetupWizard from './SetupWizard';
import StaffTab from './StaffTab';
import { AttendanceSkeleton } from './AttendanceSkeleton';
import { attendanceErrorText, attendanceRequest } from './attendance-client';
import { COPY } from './attendance-copy';
import { attendanceHref, exportHref } from './attendance-url';
import DayDialog from './DayDialog';
import PeriodStepper from './PeriodStepper';
import ReportTab from './ReportTab';
import TodayTab from './TodayTab';

interface Props {
  locale: PanelLocale;
  restaurants: { id: string; name: string }[];
  activeId: string | null;
  allowed: boolean;
  data: AttendancePageData | null;
}

/** The day dialog: whose day, and whether it opens with an empty record to fill in. */
export interface OpenDay {
  staffId: string;
  day: string;
  add: boolean;
}

interface FoundDay {
  name: string;
  archived: boolean;
  record: PanelDay;
}

function findDay(data: AttendancePageData, open: OpenDay): FoundDay | null {
  const now = data.today?.people.find((p) => p.id === open.staffId);
  if (now && now.day.day === open.day) return { name: now.name, archived: false, record: now.day };
  const person = data.report?.people.find((p) => p.id === open.staffId);
  const day = person?.days.find((d) => d.day === open.day);
  return person && day ? { name: person.name, archived: person.archived, record: day } : null;
}

export default function AttendanceClient({ locale, restaurants, activeId, allowed, data }: Props) {
  const t = COPY[locale];
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const selection = useActiveBusinessSelection(restaurants, activeId);
  // The shell asks the server for the other business; until it answers the
  // page must not show (or save to) the one before.
  const switching = selection.ready && selection.activeId !== activeId;

  const [dialog, setDialog] = useState<'poster' | 'staff' | null>(null);
  // The day as it was when it was opened: the minute-by-minute refresh behind
  // the dialog must not change (or close) what is being typed.
  const [openDay, setOpenDay] = useState<(OpenDay & FoundDay) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restarting, setRestarting] = useState(false);
  // The wizard saves the settings in its first step and stays until it is finished.
  const [wizardFor, setWizardFor] = useState<string | null>(null);
  const needsSetup = data !== null && data.moduleEnabled && data.settings === null;
  if (needsSetup && wizardFor !== data.restaurantId) setWizardFor(data.restaurantId);
  const wizard = data !== null && data.moduleEnabled && (needsSetup || wizardFor === data.restaurantId);

  // Answer a tab at once, the server's data follows.
  const [target, setTarget] = useState<AttendanceTab | null>(null);
  useEffect(() => {
    if (!pending) setTarget(null);
  }, [pending]);
  const tab = target ?? data?.tab ?? 'today';

  useEffect(() => {
    setDialog(null);
    setOpenDay(null);
    setError(null);
  }, [activeId]);

  const goTo = (next: AttendanceTab, hash = '') => {
    if (!data) return;
    setTarget(next);
    startTransition(() => router.push(`${attendanceHref(locale, data.restaurantId, { tab: next })}${hash}`, { scroll: hash !== '' }));
  };

  const restart = async () => {
    if (!data || restarting) return;
    setRestarting(true);
    setError(null);
    try {
      await attendanceRequest(data.restaurantId, 'settings', { method: 'PUT', body: { isActive: true } });
      router.refresh();
    } catch (err) {
      setError(attendanceErrorText(err, locale));
    } finally {
      setRestarting(false);
    }
  };

  const shell = (children: React.ReactNode, actions?: React.ReactNode) => (
    <div className="mx-auto w-full max-w-[1280px] space-y-4 px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
      <PageHeader title={t.title} description={t.description} actions={actions} />
      {children}
    </div>
  );

  if (restaurants.length === 0) {
    return shell(
      <EmptyState
        icon={<Clock size={22} />}
        title={t.noBusiness}
        body={t.noBusinessBody}
        action={
          <Link href={`/${locale}/dashboard/restaurants/new`} className="bz-btn-primary">
            {t.addBusiness}
          </Link>
        }
      />,
    );
  }
  if (switching) return shell(<AttendanceSkeleton />);
  if (!allowed || !data) return shell(<EmptyState icon={<Clock size={22} />} title={t.noAccess} body={t.noAccessBody} />);

  if (!data.moduleEnabled) {
    return shell(
      <div className="space-y-2.5">
        <PlanLockedNotice module="attendance" locale={locale} businessName={data.restaurantName} showForViewers />
        {data.report && (
          <section className="bz-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
            <h2 className="pn-card-title min-w-0 flex-1">{t.recordsKept}</h2>
            <PeriodStepper locale={locale} restaurantId={data.restaurantId} view={data.report} />
            <a href={exportHref(data.restaurantId, 'month', data.report.from, locale)} download className="bz-btn">
              <Download size={16} aria-hidden="true" />
              {t.download}
            </a>
          </section>
        )}
      </div>,
    );
  }

  if (wizard) {
    return shell(
      <SetupWizard
        key={data.restaurantId}
        locale={locale}
        data={data}
        onFinished={() => {
          setWizardFor(null);
          router.replace(attendanceHref(locale, data.restaurantId, { tab: 'today' }), { scroll: false });
          router.refresh();
        }}
      />,
    );
  }

  const settings = data.settings;
  const showDay = (open: OpenDay) => {
    const found = findDay(data, open);
    if (found) setOpenDay({ ...open, ...found });
  };
  const notice =
    settings && !settings.isActive ? (
      <Notice text={t.paused} action={t.restart} busy={restarting} onAction={() => void restart()} />
    ) : settings && settings.geoCheck && !settings.place && tab === 'today' ? (
      <Notice text={t.noPlace} action={t.savePlace} onAction={() => goTo('settings', '#konum')} />
    ) : null;

  return shell(
    <>
      <Tabs
        ariaLabel={t.tabsLabel}
        active={tab}
        onChange={(id) => id !== tab && goTo(id as AttendanceTab)}
        items={ATTENDANCE_TABS.map((id) => ({ id, label: t.tabs[id] }))}
        className="no-scrollbar max-sm:-mx-4 max-sm:max-w-[100vw] max-sm:overflow-x-auto max-sm:px-4"
      />
      {error && (
        <AlertBanner kind="danger" onDismiss={() => setError(null)}>
          {error}
        </AlertBanner>
      )}
      {notice}
      {target && target !== data.tab ? (
        <AttendanceSkeleton />
      ) : (
        <>
          {data.tab === 'today' && (
            <>
              {data.today && (
                <TodayTab
                  locale={locale}
                  restaurantId={data.restaurantId}
                  view={data.today}
                  onOpenDay={showDay}
                  onAddStaff={() => setDialog('staff')}
                  onError={setError}
                />
              )}
              <ModuleTrialNote module="attendance" locale={locale} />
            </>
          )}
          {data.tab === 'report' && data.report && settings && (
            <ReportTab
              locale={locale}
              restaurantId={data.restaurantId}
              restaurantName={data.restaurantName}
              view={data.report}
              graceMinutes={settings.graceMinutes}
              onOpenDay={showDay}
            />
          )}
          {data.tab === 'staff' && <StaffTab key={data.restaurantId} locale={locale} data={data} />}
          {data.tab === 'settings' && <SettingsTab key={data.restaurantId} locale={locale} data={data} />}
        </>
      )}

      {dialog === 'poster' && <DoorPosterDialog locale={locale} data={data} onClose={() => setDialog(null)} />}
      {dialog === 'staff' && <AddStaffDialog locale={locale} data={data} onClose={() => setDialog(null)} />}
      {openDay && (
        <DayDialog
          key={`${openDay.staffId}|${openDay.day}`}
          locale={locale}
          restaurantId={data.restaurantId}
          staffId={openDay.staffId}
          name={openDay.name}
          archived={openDay.archived}
          day={openDay.record}
          today={data.today?.day ?? data.report?.today ?? openDay.day}
          addFirst={openDay.add}
          onClose={() => setOpenDay(null)}
        />
      )}
    </>,
    <>
      <button type="button" className="bz-btn" onClick={() => setDialog('poster')}>
        {t.printDoor}
      </button>
      <button type="button" className="bz-btn-primary" onClick={() => setDialog('staff')}>
        {t.addStaff}
      </button>
    </>,
  );
}

/** One sentence the owner has to act on, with the button that settles it. */
function Notice({ text, action, busy = false, onAction }: { text: string; action: string; busy?: boolean; onAction: () => void }) {
  return (
    <div role="status" className="flex flex-col gap-3 rounded-[20px] bg-[#FFF4D6] px-5 py-3.5 text-[14px] leading-[1.5] text-pn-ink sm:flex-row sm:items-center sm:justify-between">
      <p className="min-w-0">{text}</p>
      <button
        type="button"
        onClick={onAction}
        disabled={busy}
        aria-busy={busy || undefined}
        className="inline-flex min-h-11 shrink-0 items-center justify-center self-start whitespace-nowrap rounded-full bg-white px-5 text-[14px] font-medium transition-[background-color,transform] duration-200 hover:bg-[#FFFBEF] active:scale-[.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent disabled:opacity-60 sm:min-h-10 sm:self-auto"
      >
        {action}
      </button>
    </div>
  );
}
