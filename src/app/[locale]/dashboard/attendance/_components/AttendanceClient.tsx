'use client';

// Frame of the staff hours page (CLAUDE.md §68): header, tabs, the one notice
// that matters most and the dialogs opened from more than one place. The data
// comes from the server; after a save the page is asked for again, so nothing
// here keeps its own copy of a record.
import { useCallback, useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Clock } from 'lucide-react';
import { AlertBanner, EmptyState, PageHeader, Tabs, useConfirmDialog } from '@/components/ui';
import { useActiveBusinessSelection } from '@/components/audits/useActiveBusinessSelection';
import { useUnsavedGuard } from '@/components/audits/useUnsavedGuard';
import PlanLockedNotice from '@/components/dashboard/plan/PlanLockedNotice';
import ModuleTrialNote from '@/components/dashboard/plan/ModuleTrialNote';
import { ATTENDANCE_TABS, type AttendancePageData, type AttendanceTab, type PanelDay, type PanelLocale } from '@/lib/attendance-panel';
import AddStaffDialog from './AddStaffDialog';
import DoorPosterDialog from './DoorPosterDialog';
import SettingsTab, { type HoursDraft } from './SettingsTab';
import SetupWizard from './SetupWizard';
import StaffTab from './StaffTab';
import { AttendanceSkeleton } from './AttendanceSkeleton';
import { AttendanceRequestError, attendanceErrorText, attendanceRequest } from './attendance-client';
import { COPY } from './attendance-copy';
import { attendanceHref } from './attendance-url';
import DayDialog from './DayDialog';
import KeptRecords from './KeptRecords';
import PlanTab from './PlanTab';
import ReportTab from './ReportTab';
import RequestsCard from './RequestsCard';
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

/**
 * Changed working hours that are not saved yet, by business. Kept outside the
 * page: whoever leaves with the browser's back button or the search is not
 * asked, and finds them again. Only "leave without saving" drops them.
 */
const DRAFTS = new Map<string, HoursDraft>();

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
  const [openDay, setOpenDay] = useState<(OpenDay & FoundDay & { times: number; notice: string | null }) | null>(null);
  // Somebody scanned (or a colleague saved) while the dialog was open: it is
  // opened again with the day as it is now, once the page knows it.
  const [outdated, setOutdated] = useState<string | null>(null);
  const [reloading, startReload] = useTransition();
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
    setOutdated(null);
    setError(null);
  }, [activeId]);

  useEffect(() => {
    if (!outdated || reloading || !openDay || !data) return;
    const found = findDay(data, openDay);
    setOutdated(null);
    setOpenDay(found && { ...openDay, ...found, add: false, times: openDay.times + 1, notice: outdated });
    if (!found) setError(outdated);
  }, [outdated, reloading, openDay, data]);

  const [confirm, ask] = useConfirmDialog();
  const [unsaved, setUnsaved] = useState(() => DRAFTS.size > 0);
  const businessId = data?.restaurantId ?? '';
  const keepDraft = useCallback(
    (draft: HoursDraft | null) => {
      if (draft) DRAFTS.set(businessId, draft);
      else DRAFTS.delete(businessId);
      setUnsaved(DRAFTS.size > 0);
    },
    [businessId],
  );
  useUnsavedGuard({
    active: unsaved,
    onBlocked: (href) => {
      // Another week of the report is still this page.
      if (href.split(/[?#]/)[0] === window.location.pathname) return router.push(href, { scroll: false });
      ask({
        title: t.leaveTitle,
        body: t.leaveBody,
        confirmLabel: t.leaveDo,
        cancelLabel: t.keep,
        onConfirm: () => {
          DRAFTS.clear();
          router.push(href);
        },
      });
    },
  });

  const goTo = (next: AttendanceTab, hash = '') => {
    if (!data) return;
    // Without a connection the browser would replace the panel by its error page.
    if (!navigator.onLine) return setError(attendanceErrorText(new AttendanceRequestError('OFFLINE'), locale));
    setError(null);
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
      {/* Here, so that a link stopped by the guard is asked about whatever the page shows. */}
      {confirm}
    </div>
  );

  const errorBanner = error && (
    <AlertBanner kind="danger" onDismiss={() => setError(null)}>
      {error}
    </AlertBanner>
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
        {errorBanner}
        {data.report && data.staff && (
          <KeptRecords locale={locale} restaurantId={data.restaurantId} view={data.report} staff={data.staff} onError={setError} />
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
    if (found) setOpenDay({ ...open, ...found, times: 1, notice: null });
  };
  const notice =
    settings && !data.businessActive ? (
      <Notice text={t.businessPaused(data.restaurantName)} action={t.businessStatus} href={`/${locale}/dashboard/restaurants/${data.restaurantId}/settings?section=status`} />
    ) : settings && !settings.isActive ? (
      <Notice text={t.paused} action={t.restart} busy={restarting} onAction={() => void restart()} />
    ) : unsaved && DRAFTS.has(data.restaurantId) && tab !== 'settings' ? (
      <Notice text={t.unsavedHours} action={t.openSettings} onAction={() => goTo('settings')} />
    ) : settings && settings.geoCheck && !settings.place && settings.doorMode === 'print' && tab === 'today' ? (
      <Notice text={t.noPlace} action={t.savePlace} onAction={() => goTo('settings', '#konum')} />
    ) : null;

  return shell(
    <>
      <Tabs
        ariaLabel={t.tabsLabel}
        active={tab}
        onChange={(id) => id !== tab && goTo(id as AttendanceTab)}
        items={ATTENDANCE_TABS.map((id) => ({ id, label: t.tabs[id], ...(id === 'today' && data.openRequests > 0 ? { count: data.openRequests } : {}) }))}
        className="no-scrollbar max-sm:-mx-4 max-sm:max-w-[100vw] max-sm:overflow-x-auto max-sm:px-4"
      />
      {errorBanner}
      {notice}
      {target && target !== data.tab ? (
        <AttendanceSkeleton />
      ) : (
        <>
          {data.tab === 'today' && (
            <>
              {data.requests.length > 0 && <RequestsCard locale={locale} restaurantId={data.restaurantId} requests={data.requests} onError={setError} />}
              {data.today && (
                <TodayTab
                  locale={locale}
                  restaurantId={data.restaurantId}
                  view={data.today}
                  staffCount={data.staffCount}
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
              overtime={settings.overtime}
              onOpenDay={showDay}
              onError={setError}
            />
          )}
          {data.tab === 'plan' && data.plan && settings && (
            <PlanTab
              key={data.restaurantId}
              locale={locale}
              restaurantId={data.restaurantId}
              restaurantName={data.restaurantName}
              view={data.plan}
              shiftTypes={settings.shiftTypes}
              overtime={settings.overtime}
              onAddStaff={() => setDialog('staff')}
            />
          )}
          {data.tab === 'staff' && <StaffTab key={data.restaurantId} locale={locale} data={data} />}
          {data.tab === 'settings' && (
            <SettingsTab key={data.restaurantId} locale={locale} data={data} draft={DRAFTS.get(data.restaurantId) ?? null} onDraft={keepDraft} />
          )}
        </>
      )}

      {dialog === 'poster' && <DoorPosterDialog locale={locale} data={data} onClose={() => setDialog(null)} />}
      {dialog === 'staff' && <AddStaffDialog locale={locale} data={data} onClose={() => setDialog(null)} />}
      {openDay && (
        <DayDialog
          // Opened again, it starts from the times of now.
          key={`${openDay.staffId}|${openDay.day}|${openDay.times}`}
          locale={locale}
          restaurantId={data.restaurantId}
          staffId={openDay.staffId}
          name={openDay.name}
          archived={openDay.archived}
          day={openDay.record}
          today={data.today?.day ?? data.report?.today ?? openDay.day}
          addFirst={openDay.add}
          notice={openDay.notice}
          onOutdated={(text) => {
            setOutdated(text);
            startReload(() => router.refresh());
          }}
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
function Notice({ text, action, busy = false, ...to }: { text: string; action: string; busy?: boolean } & ({ href: string } | { onAction: () => void })) {
  const look =
    'inline-flex min-h-11 shrink-0 items-center justify-center self-start whitespace-nowrap rounded-full bg-white px-5 text-[14px] font-medium transition-[background-color,transform] duration-200 hover:bg-[#FFFBEF] active:scale-[.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent disabled:opacity-60 sm:min-h-10 sm:self-auto';
  return (
    <div role="status" className="flex flex-col gap-3 rounded-[20px] bg-pn-warn-soft px-5 py-3.5 text-[14px] leading-[1.5] text-pn-ink sm:flex-row sm:items-center sm:justify-between">
      <p className="min-w-0">{text}</p>
      {'href' in to ? (
        <Link href={to.href} className={look}>
          {action}
        </Link>
      ) : (
        <button type="button" onClick={to.onAction} disabled={busy} aria-busy={busy || undefined} className={look}>
          {action}
        </button>
      )}
    </div>
  );
}
