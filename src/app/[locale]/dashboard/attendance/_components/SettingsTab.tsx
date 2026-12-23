'use client';

import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, Copy, ExternalLink, Loader2 } from 'lucide-react';
import { APSwitch, useConfirmDialog } from '@/components/ui';
import type { AttendancePageData, PanelLocale, PanelSettings } from '@/lib/attendance-panel';
import { attendanceRequest } from './attendance-client';
import { NfcTag, PrintSign } from './DoorCode';
import { HoursEditor } from './HoursEditor';
import { PlacePicker } from './PlaceCard';
import { Choices, CopyButton, SaveNote, useSave } from './setup-kit';
import { setupCopy } from './setup-copy';
import { draftHours, sameHours, weekDraft } from './setup-text';

const GRACE_CHOICES = [0, 5, 10, 15];
const RADIUS_CHOICES = [100, 150, 300, 500];
/** The usual choices, and the stored one when it is none of them. */
const withCurrent = (choices: number[], current: number) => (choices.includes(current) ? choices : [...choices, current].sort((a, b) => a - b));

/** Which card says that a change was saved. */
const KEYS = {
  hours: ['hours'],
  door: ['door'],
  place: ['geoCheck', 'geoStrict', 'radiusMeters'],
  report: ['weeklyReport'],
  screen: ['keypad', 'doorMode', 'screen'],
  active: ['isActive'],
} as const;

interface Props {
  locale: PanelLocale;
  data: AttendancePageData;
  /** True while changed working hours wait for "Kaydet"; everything else here saves at once. */
  onUnsaved: (unsaved: boolean) => void;
}

export default function SettingsTab({ data, ...props }: Props) {
  return data.settings ? <Settings {...props} data={data} initial={data.settings} /> : null;
}

function Settings({ locale, data, initial, onUnsaved }: Props & { initial: PanelSettings }) {
  const t = setupCopy(locale);
  const router = useRouter();
  const [confirm, ask] = useConfirmDialog();
  const { state, run } = useSave(locale);
  const [settings, setSettings] = useState(initial);
  useEffect(() => setSettings(initial), [initial]);

  // The notice on the first tab leads here.
  const placeCard = useRef<HTMLElement>(null);
  useEffect(() => {
    if (window.location.hash === '#konum') placeCard.current?.scrollIntoView({ block: 'start' });
  }, []);

  // The switch moves at once; the saves behind it run one after the other and
  // each answer touches only what it changed.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const save = (key: string, patch: Partial<PanelSettings>): Promise<boolean> => {
    const only = (from: PanelSettings) => Object.fromEntries(Object.keys(patch).map((name) => [name, from[name as keyof PanelSettings]]));
    const before = only(settings);
    setSettings((now) => ({ ...now, ...patch }));
    const job = queue.current.then(async () => {
      const answer = await run(key, () => attendanceRequest<{ settings: PanelSettings }>(data.restaurantId, 'settings', { method: 'PUT', body: patch }));
      const after = answer ? only(answer.settings) : before;
      setSettings((now) => ({ ...now, ...after }));
      if (answer) router.refresh();
      return answer !== null;
    });
    queue.current = job;
    return job;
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
          busy={state.busy === 'hours'}
          onSave={(patch) => save('hours', patch)}
          onUnsaved={onUnsaved}
          note={note('hours')}
        />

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
              disabled={busy}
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
            {note('screen')}
          </div>
        </ScreenCard>

        <Card title={settings.isActive ? t.pause.title : t.pause.pausedTitle} className="order-6">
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
              disabled={busy}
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
function QuietButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="inline-flex min-h-[44px] items-center rounded-full text-[14px] font-medium text-pn-ink underline decoration-[#BDBDBD] underline-offset-4 transition-colors duration-200 hover:decoration-pn-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent disabled:opacity-50"
    >
      {children}
    </button>
  );
}

function HoursCard({
  locale,
  settings,
  busy,
  onSave,
  onUnsaved,
  note,
}: {
  locale: PanelLocale;
  settings: PanelSettings;
  busy: boolean;
  onSave: (patch: Pick<PanelSettings, 'hours' | 'graceMinutes'>) => Promise<boolean>;
  onUnsaved: (unsaved: boolean) => void;
  note: ReactNode;
}) {
  const t = setupCopy(locale);
  const [week, setWeek] = useState(() => weekDraft(settings.hours));
  const [grace, setGrace] = useState(settings.graceMinutes);
  // Saved hours replace the draft only when they really changed, not with every refresh of the page.
  const stored = JSON.stringify([settings.hours, settings.graceMinutes]);
  const seen = useRef(stored);
  useEffect(() => {
    if (seen.current === stored) return;
    seen.current = stored;
    setWeek(weekDraft(settings.hours));
    setGrace(settings.graceMinutes);
  }, [stored, settings.hours, settings.graceMinutes]);

  const hours = draftHours(week);
  const dirty = hours === null || !sameHours(hours, settings.hours) || grace !== settings.graceMinutes;
  useEffect(() => {
    onUnsaved(dirty);
    return () => onUnsaved(false);
  }, [dirty, onUnsaved]);
  return (
    <Card title={t.hours.title} className="order-1">
      <HoursEditor locale={locale} value={week} onChange={setWeek} />
      <GraceChoice locale={locale} value={grace} onChange={setGrace} className="mt-5 border-t border-pn-line pt-5" />
      <p className="mt-5 text-[13px] leading-[1.45] text-[#737373]">{t.hours.fromToday}</p>
      {dirty && (
        <button
          type="button"
          className="bz-btn-primary mt-4 inline-flex items-center justify-center max-sm:w-full"
          disabled={busy || hours === null}
          onClick={() => hours && void onSave({ hours, graceMinutes: grace })}
        >
          {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
          {t.save}
        </button>
      )}
      {note}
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
