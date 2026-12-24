'use client';

import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, Copy, ExternalLink } from 'lucide-react';
import { APSwitch, PulseSelect, useConfirmDialog } from '@/components/ui';
import { dayRanges, holidaysAfter, OVERTIME_HOURS, weekdayOf } from '@/lib/attendance';
import type { AttendancePageData, PanelLocale, PanelSettings } from '@/lib/attendance-panel';
import { shiftDayKey } from '@/lib/period-window';
import { rangeWords } from '@/lib/staff-words';
import { accessCopy } from './access-copy';
import { attendanceRequest } from './attendance-client';
import { NfcTag, PrintSign } from './DoorCode';
import { HoursEditor } from './HoursEditor';
import { MonthCalendar } from './MonthCalendar';
import { PlacePicker } from './PlaceCard';
import { BusyButton, Choices, CopyButton, SaveNote, useSave } from './setup-kit';
import { setupCopy } from './setup-copy';
import { draftHours, sameHours, weekDraft, type DayDraft } from './setup-text';

const GRACE_CHOICES = [0, 5, 10, 15];
const RADIUS_CHOICES = [100, 150, 300, 500];
/** The usual choices, and the stored one when it is none of them. */
const withCurrent = (choices: number[], current: number) => (choices.includes(current) ? choices : [...choices, current].sort((a, b) => a - b));

/** Which card says that a change was saved. */
const KEYS = {
  hours: ['hours'],
  holidays: ['holidays'],
  door: ['door'],
  place: ['geoCheck', 'geoStrict', 'radiusMeters'],
  report: ['weeklyReport'],
  overtime: ['overtime'],
  screen: ['keypad', 'doorMode', 'screen'],
  active: ['isActive'],
  panel: ['requestsOpen', 'requestMails'],
} as const;

/** Changed working hours that wait for "Kaydet"; everything else here saves at once. */
export interface HoursDraft {
  week: DayDraft[];
  grace: number;
  /** The saved hours it was made from. */
  stored: string;
}

interface Props {
  locale: PanelLocale;
  data: AttendancePageData;
  /** The page keeps it, so opening another tab loses nothing. */
  draft: HoursDraft | null;
  onDraft: (draft: HoursDraft | null) => void;
}

export default function SettingsTab({ data, ...props }: Props) {
  return data.settings ? <Settings {...props} data={data} initial={data.settings} /> : null;
}

function Settings({ locale, data, initial, draft, onDraft }: Props & { initial: PanelSettings }) {
  const t = setupCopy(locale);
  const a = accessCopy(locale);
  const router = useRouter();
  const [confirm, ask] = useConfirmDialog();
  const { state, run } = useSave(locale);
  const [settings, setSettings] = useState(initial);
  // Saves that are still on their way. What the page reads in between knows
  // nothing of them and would turn a switch back for a moment.
  const waiting = useRef(0);
  // Closed days are tapped quickly one after the other: what the server said last, and the taps it has not answered yet.
  const holidays = useRef({ said: initial.holidays, tapped: [] as { day: string; closed: boolean }[] });
  useEffect(() => {
    if (waiting.current > 0) return;
    setSettings(initial);
    holidays.current.said = initial.holidays;
  }, [initial]);

  // The notice on the first tab leads here.
  const placeCard = useRef<HTMLElement>(null);
  useEffect(() => {
    if (window.location.hash === '#konum') placeCard.current?.scrollIntoView({ block: 'start' });
  }, []);

  // Saves run one after the other; the page is read again after the last one.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const send = (key: string, path: string, init: Parameters<typeof attendanceRequest>[2], settle: (saved: PanelSettings | null) => void): Promise<boolean> => {
    waiting.current += 1;
    const job = queue.current.then(async () => {
      const answer = await run(key, () => attendanceRequest<{ settings: PanelSettings }>(data.restaurantId, path, init));
      settle(answer && answer.settings);
      waiting.current -= 1;
      if (answer && waiting.current === 0) router.refresh();
      return answer !== null;
    });
    queue.current = job;
    return job;
  };
  /** The switch moves at once, and each answer touches only what it changed. */
  const save = (key: string, patch: Partial<PanelSettings>): Promise<boolean> => {
    const only = (from: PanelSettings) => Object.fromEntries(Object.keys(patch).map((name) => [name, from[name as keyof PanelSettings]]));
    const before = only(settings);
    setSettings((now) => ({ ...now, ...patch }));
    return send(key, 'settings', { method: 'PUT', body: patch }, (saved) => setSettings((now) => ({ ...now, ...(saved ? only(saved) : before) })));
  };
  // Typed hours are taken over only once they are saved: a refused save must leave them in the form.
  const saveHours = (body: Pick<PanelSettings, 'hours' | 'graceMinutes'>) =>
    send('hours', 'settings', { method: 'PUT', body }, (saved) => {
      if (!saved) return;
      setSettings((now) => ({ ...now, hours: saved.hours, graceMinutes: saved.graceMinutes }));
      // Told to the page here as well: another tab may be open by now, and the form gone.
      onDraft(null);
    });
  const toggleHoliday = (day: string) => {
    const closed = !settings.holidays.includes(day);
    const { tapped } = holidays.current;
    const show = () => setSettings((now) => ({ ...now, holidays: tapped.reduce((days, tap) => holidaysAfter(days, [tap.day], tap.closed), holidays.current.said) }));
    tapped.push({ day, closed });
    show();
    void send('holidays', 'holidays', { method: 'POST', body: { from: day, to: day, closed } }, (saved) => {
      tapped.shift();
      if (saved) holidays.current.said = saved.holidays;
      show();
    });
  };
  const renew = async (which: 'door' | 'screen') => {
    const answer = await run(which, () => attendanceRequest<{ settings: PanelSettings }>(data.restaurantId, 'door', { method: 'POST', body: { which } }));
    if (!answer) return;
    setSettings(answer.settings);
    router.refresh();
  };
  const busy = state.busy !== null;
  const note = (card: keyof typeof KEYS) => <SaveNote state={state} keys={KEYS[card]} locale={locale} className="mt-3" />;

  return (
    // Two columns that fill up on their own; on phones one column in the order things are needed.
    <div className="flex flex-col gap-2.5 lg:grid lg:grid-cols-2 lg:items-start">
      <div className="contents lg:flex lg:flex-col lg:gap-2.5">
        <HoursCard
          key={data.restaurantId}
          locale={locale}
          settings={settings}
          kept={draft}
          onDraft={onDraft}
          onSave={saveHours}
          note={note('hours')}
        />

        <HolidaysCard locale={locale} settings={settings} today={data.currentDay} onToggle={toggleHoliday} note={note('holidays')} />

        <Card title={t.report.title} className="order-4">
          <APSwitch
            checked={settings.weeklyReport}
            onChange={(weeklyReport) => void save('weeklyReport', { weeklyReport })}
            label={t.report.on}
            sublabel={t.report.where(data.reportEmail)}
            className="min-h-[44px]"
          />
          {note('report')}
        </Card>

        <Card title={t.overtime.title} className="order-4">
          <p className="text-[14px] font-medium text-pn-ink">{t.overtime.limit}</p>
          <p className="mb-3 mt-0.5 text-[13px] leading-[1.45] text-[#737373]">{t.overtime.limitHint}</p>
          <PulseSelect
            value={String(settings.overtime.weekHours)}
            onChange={(value) => void save('overtime', { overtime: { ...settings.overtime, weekHours: Number(value) } })}
            options={OVERTIME_HOURS.map((hours) => ({ value: String(hours), label: hours === 0 ? t.overtime.none : t.overtime.hours(hours) }))}
            ariaLabel={t.overtime.limit}
            className="max-w-[260px]"
          />
          {settings.overtime.weekHours > 0 && (
            <APSwitch
              checked={settings.overtime.breaks}
              onChange={(breaks) => void save('overtime', { overtime: { ...settings.overtime, breaks } })}
              label={t.overtime.breaks}
              sublabel={t.overtime.breaksHint}
              className="mt-4 min-h-[44px]"
            />
          )}
          {note('overtime')}
        </Card>

        <ScreenCard locale={locale} open={settings.doorMode === 'screen'}>
          <div className="flex flex-wrap gap-2">
            <a className="bz-btn inline-flex items-center justify-center max-sm:w-full" href={settings.screenUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={16} aria-hidden="true" />
              {t.screen.openIt}
            </a>
            <CopyButton
              className="bz-btn inline-flex items-center justify-center max-sm:w-full"
              icon={<Copy size={16} aria-hidden="true" />}
              text={settings.screenUrl}
              label={t.screen.copy}
              done={t.nfc.copied}
              failed={t.copyFailed}
            />
          </div>
          <APSwitch
            checked={settings.keypad}
            onChange={(keypad) => void save('keypad', { keypad })}
            label={t.screen.keypad}
            sublabel={t.screen.keypadHint}
            className="min-h-[44px]"
          />
          <APSwitch
            checked={settings.doorMode === 'screen'}
            onChange={(only) =>
              only
                ? ask({
                    title: t.screen.onlyTitle,
                    body: t.screen.onlyBody,
                    confirmLabel: t.screen.onlyDo,
                    cancelLabel: t.cancel,
                    onConfirm: async () => void (await save('doorMode', { doorMode: 'screen' })),
                  })
                : void save('doorMode', { doorMode: 'print' })
            }
            label={t.screen.only}
            sublabel={t.screen.onlyHint}
            className="min-h-[44px]"
          />
          <div className="border-t border-pn-line pt-3">
            <QuietButton
              busy={busy}
              onClick={() =>
                ask({
                  title: t.screen.renewTitle,
                  body: t.screen.renewBody,
                  confirmLabel: t.screen.renew,
                  cancelLabel: t.cancel,
                  variant: 'danger',
                  onConfirm: () => renew('screen'),
                })
              }
            >
              {t.screen.renew}
            </QuietButton>
            <p className="text-[13px] leading-[1.45] text-[#737373]">{t.screen.renewWhen}</p>
            {note('screen')}
          </div>
        </ScreenCard>

        <Card title={settings.isActive ? t.pause.title : t.pause.pausedTitle} className="order-7">
          <p className="text-[14px] leading-[1.55] text-[#525252]">{settings.isActive ? t.pause.lead : t.pause.pausedLead}</p>
          <button
            type="button"
            className="bz-btn mt-4 max-sm:w-full"
            onClick={() =>
              settings.isActive
                ? ask({
                    title: t.pause.confirmTitle,
                    body: t.pause.confirmBody,
                    confirmLabel: t.pause.stop,
                    cancelLabel: t.cancel,
                    onConfirm: async () => void (await save('isActive', { isActive: false })),
                  })
                : void save('isActive', { isActive: true })
            }
          >
            {settings.isActive ? t.pause.stop : t.pause.start}
          </button>
          {note('active')}
        </Card>
      </div>

      <div className="contents lg:flex lg:flex-col lg:gap-2.5">
        <Card title={t.door.title} className="order-2">
          <PrintSign locale={locale} data={data} settings={settings}>
            <p>{t.door.fixed}</p>
          </PrintSign>
          <div className="mt-5 border-t border-pn-line pt-5">
            <NfcTag locale={locale} url={settings.nfcUrl} />
          </div>
          <div className="mt-5 border-t border-pn-line pt-3">
            <QuietButton
              busy={busy}
              onClick={() =>
                ask({
                  title: t.door.renewTitle,
                  body: t.door.renewBody,
                  confirmLabel: t.door.renew,
                  cancelLabel: t.cancel,
                  variant: 'danger',
                  onConfirm: () => renew('door'),
                })
              }
            >
              {t.door.renew}
            </QuietButton>
            <p className="text-[13px] leading-[1.45] text-[#737373]">{t.door.renewWhen}</p>
            {state.done === 'door' ? (
              <p role="status" className="mt-2 text-[13px] text-[#23863A]">
                {t.door.renewed}
              </p>
            ) : (
              note('door')
            )}
          </div>
        </Card>

        <Card title={t.place.title} id="konum" innerRef={placeCard} className="order-3">
          <APSwitch
            checked={settings.geoCheck}
            onChange={(geoCheck) => void save('geoCheck', { geoCheck })}
            label={t.place.check}
            sublabel={settings.geoCheck && !settings.place ? t.place.checkIdle : t.place.checkHint}
            className="min-h-[44px]"
          />
          {settings.geoCheck && (
            <>
              <div className="mt-5 border-t border-pn-line pt-5">
                <PlacePicker
                  locale={locale}
                  restaurantId={data.restaurantId}
                  place={settings.place}
                  onSaved={(place) => {
                    setSettings((now) => ({ ...now, place, geoCheck: true }));
                    router.refresh();
                  }}
                />
              </div>
              <div className="mt-5 border-t border-pn-line pt-5">
                <p className="text-[14px] font-medium text-pn-ink">{t.place.radius}</p>
                <p className="mb-3 mt-0.5 text-[13px] leading-[1.45] text-[#737373]">{t.place.radiusHint}</p>
                <Choices
                  label={t.place.radius}
                  value={settings.radiusMeters}
                  onChange={(radiusMeters) => void save('radiusMeters', { radiusMeters })}
                  options={withCurrent(RADIUS_CHOICES, settings.radiusMeters).map((value) => ({ value, label: `${value} m` }))}
                />
              </div>
              <div className="mt-5 border-t border-pn-line pt-5">
                <APSwitch
                  checked={!settings.geoStrict}
                  onChange={(lenient) => void save('geoStrict', { geoStrict: !lenient })}
                  label={t.place.lenient}
                  sublabel={t.place.lenientHint}
                  className="min-h-[44px]"
                />
              </div>
            </>
          )}
          {note('place')}
        </Card>

        <Card title={a.panel.title} className="order-4">
          <p className="mb-4 text-[14px] leading-[1.55] text-[#525252]">{a.panel.lead}</p>
          <APSwitch
            checked={settings.requestsOpen}
            onChange={(requestsOpen) => void save('requestsOpen', { requestsOpen })}
            label={a.panel.requests}
            sublabel={a.panel.requestsHint}
            className="min-h-[44px]"
          />
          {settings.requestsOpen && (
            <APSwitch
              checked={settings.requestMails}
              onChange={(requestMails) => void save('requestMails', { requestMails })}
              label={a.panel.mails}
              sublabel={a.panel.mailsTo(data.reportEmail)}
              className="mt-4 min-h-[44px]"
            />
          )}
          {note('panel')}
          <div className="mt-5">
            <a className="bz-btn inline-flex items-center justify-center max-sm:w-full" href={`/personel/giris?i=${data.slug}`} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={16} aria-hidden="true" />
              {a.panel.open}
            </a>
          </div>
        </Card>

        <NoticeCard locale={locale} data={data} />
      </div>
      {confirm}
    </div>
  );
}

function Card({ title, children, id, innerRef, className = '' }: { title: string; children: ReactNode; id?: string; innerRef?: Ref<HTMLElement>; className?: string }) {
  return (
    <section ref={innerRef} id={id} className={`bz-card scroll-mt-20 p-5 lg:scroll-mt-4 sm:p-6 ${className}`}>
      <h2 className="pn-card-title mb-4 text-pn-ink">{title}</h2>
      {children}
    </section>
  );
}

/** Something that breaks what already hangs on the door: a text, not a button that asks to be pressed. */
function QuietButton({ children, onClick, busy }: { children: ReactNode; onClick: () => void; busy: boolean }) {
  return (
    <BusyButton
      busy={busy}
      spinner={0}
      onClick={onClick}
      className="inline-flex min-h-[44px] items-center rounded-full text-[14px] font-medium text-pn-ink underline decoration-[#BDBDBD] underline-offset-4 transition-colors duration-200 hover:decoration-pn-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
    >
      {children}
    </BusyButton>
  );
}

function HoursCard({
  locale,
  settings,
  kept,
  onDraft,
  onSave,
  note,
}: {
  locale: PanelLocale;
  settings: PanelSettings;
  /** What was typed before another tab was opened. */
  kept: HoursDraft | null;
  onDraft: (draft: HoursDraft | null) => void;
  onSave: (hours: Pick<PanelSettings, 'hours' | 'graceMinutes'>) => Promise<boolean>;
  note: ReactNode;
}) {
  const t = setupCopy(locale);
  const stored = JSON.stringify([settings.hours, settings.graceMinutes]);
  const fromStored = (): HoursDraft => ({ week: weekDraft(settings.hours), grace: settings.graceMinutes, stored });
  const [draft, setDraft] = useState<HoursDraft>(() => (kept?.stored === stored ? kept : fromStored()));
  // Saved hours replace the draft only when they really changed, not with every refresh of the page.
  if (draft.stored !== stored) setDraft(fromStored());
  const { week, grace } = draft;

  const hours = draftHours(week);
  const dirty = hours === null || !sameHours(hours, settings.hours) || grace !== settings.graceMinutes;
  useEffect(() => onDraft(dirty ? draft : null), [dirty, draft, onDraft]);

  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!hours) return;
    setSaving(true);
    await onSave({ hours, graceMinutes: grace });
    setSaving(false);
  };
  return (
    <Card title={t.hours.title} className="order-1">
      {/* The answer puts the saved hours in the form, so nothing can be typed until it is there. */}
      <fieldset disabled={saving} className="min-w-0">
        <HoursEditor locale={locale} value={week} onChange={(next) => setDraft((now) => ({ ...now, week: next }))} />
        <GraceChoice locale={locale} value={grace} onChange={(next) => setDraft((now) => ({ ...now, grace: next }))} className="mt-5 border-t border-pn-line pt-5" />
      </fieldset>
      <p className="mt-5 text-[13px] leading-[1.45] text-[#737373]">{t.hours.fromToday}</p>
      {dirty && (
        <BusyButton className="bz-btn-primary mt-4 inline-flex items-center justify-center max-sm:w-full" busy={saving} disabled={hours === null} onClick={() => void save()}>
          {t.save}
        </BusyButton>
      )}
      {note}
    </Card>
  );
}

function HolidaysCard({
  locale,
  settings,
  today,
  onToggle,
  note,
}: {
  locale: PanelLocale;
  settings: PanelSettings;
  today: string;
  onToggle: (day: string) => void;
  note: ReactNode;
}) {
  const t = setupCopy(locale).holidays;
  // One month is in sight at a time, so the days ahead are written out as well.
  const coming = dayRanges(settings.holidays).filter((range) => range.to >= today);
  return (
    <Card title={t.title} className="order-1">
      <p className="mb-4 text-[14px] leading-[1.55] text-[#525252]">{t.lead}</p>
      <MonthCalendar
        locale={locale}
        startAt={today}
        min={shiftDayKey(today, -365)}
        max={shiftDayKey(today, 730)}
        today={today}
        isOn={(day) => settings.holidays.includes(day)}
        isPale={(day) => settings.hours[weekdayOf(day)] === null}
        onPick={onToggle}
        label={t.title}
      />
      {coming.length > 0 && <p className="mt-3 text-[14px] leading-[1.5] text-pn-ink">{t.coming(coming.map((range) => rangeWords(range, locale)).join(', '))}</p>}
      {note}
    </Card>
  );
}

/** What the staff can read about their data, and what the owner still has to fill in for it. */
function NoticeCard({ locale, data }: { locale: PanelLocale; data: AttendancePageData }) {
  const t = setupCopy(locale).notice;
  const gaps = data.noticeGaps;
  return (
    <Card title={t.title} className="order-6">
      <p className="text-[14px] leading-[1.55] text-[#525252]">{t.lead}</p>
      {gaps && (gaps.address || gaps.contact) && (
        <p className="mt-4 rounded-[14px] bg-[#FFF4D6] px-4 py-3 text-[14px] leading-[1.5] text-pn-ink">
          {t.gaps(gaps)}{' '}
          <Link
            href={`/${locale}/dashboard/restaurants/${data.restaurantId}/settings?section=general`}
            className="font-medium underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
          >
            {t.fill}
          </Link>
        </p>
      )}
      <a className="bz-btn mt-4 inline-flex items-center justify-center max-sm:w-full" href={`/mesai/${data.slug}/aydinlatma`} target="_blank" rel="noopener noreferrer">
        <ExternalLink size={16} aria-hidden="true" />
        {t.open}
      </a>
    </Card>
  );
}

export function GraceChoice({ locale, value, onChange, className = '' }: { locale: PanelLocale; value: number; onChange: (value: number) => void; className?: string }) {
  const t = setupCopy(locale).hours;
  return (
    <div className={className}>
      <p className="text-[14px] font-medium text-pn-ink">{t.grace}</p>
      <p className="mb-3 mt-0.5 text-[13px] leading-[1.45] text-[#737373]">{t.graceHint}</p>
      <Choices label={t.grace} value={value} onChange={onChange} options={withCurrent(GRACE_CHOICES, value).map((minutes) => ({ value: minutes, label: t.minutes(minutes) }))} />
    </div>
  );
}

function ScreenCard({ locale, open: initiallyOpen, children }: { locale: PanelLocale; open: boolean; children: ReactNode }) {
  const t = setupCopy(locale).screen;
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <section className="bz-card order-5 p-5 sm:p-6">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="att-screen"
          onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-between gap-4 rounded-[14px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-4"
        >
          <span className="min-w-0">
            <span className="pn-card-title block text-pn-ink">{t.title}</span>
            <span className="mt-1 block text-[14px] font-normal leading-[1.5] tracking-normal text-[#737373]">{t.lead}</span>
          </span>
          <ChevronDown size={18} aria-hidden="true" className={`shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      <div id="att-screen" hidden={!open} className="mt-5 space-y-5 [&[hidden]]:hidden">
        {children}
      </div>
    </section>
  );
}
