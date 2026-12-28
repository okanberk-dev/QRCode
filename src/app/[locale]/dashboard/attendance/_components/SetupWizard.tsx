'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Pencil } from 'lucide-react';
import { useConfirmDialog } from '@/components/ui';
import { WIZARD_BACK_CLASS, WIZARD_NEXT_CLASS, WizardFooter, WizardPanel, WizardSteps } from '@/components/ui/WizardSteps';
import { useStepHistory } from '@/components/ui/useStepHistory';
import { DEFAULT_WEEK_HOURS, weekHoursJson } from '@/lib/attendance';
import type { AttendancePageData, PanelLocale, PanelSettings, PanelStaff } from '@/lib/attendance-panel';
import { accessCopy } from './access-copy';
import { attendanceRequest } from './attendance-client';
import { NfcTag, PrintSign } from './DoorCode';
import { EditStaffDialog } from './EditStaffDialog';
import { HandOverList, slipsOf, useHandOver, WayChoice } from './HandOver';
import { HoursEditor } from './HoursEditor';
import { PeopleForm, usePeopleForm } from './PeopleForm';
import { PlacePicker } from './PlaceCard';
import { GraceChoice } from './SettingsTab';
import { SaveNote, StaffCode, useSave } from './setup-kit';
import { setupCopy } from './setup-copy';
import { draftHours, sameHours, weekDraft } from './setup-text';
import { PrintSlipsButton } from './StaffSlips';

const USUAL_GRACE = 5;

/**
 * From nothing to a sign on the door: hours, people, door. Each step is
 * saved when the next one opens; all three stay mounted, so going back finds
 * everything as it was typed.
 */
export default function SetupWizard({ locale, data, onFinished }: { locale: PanelLocale; data: AttendancePageData; onFinished: () => void }) {
  const t = setupCopy(locale);
  const a = accessCopy(locale);
  const w = t.wizard;
  // The page behind the wizard has to know what is saved by the time it closes.
  const router = useRouter();
  const [step, setStep] = useState(0);
  const { state, run } = useSave(locale);
  const [settings, setSettings] = useState<PanelSettings | null>(data.settings);
  const [week, setWeek] = useState(() => weekDraft(data.settings?.hours ?? weekHoursJson(DEFAULT_WEEK_HOURS)));
  const [grace, setGrace] = useState(data.settings?.graceMinutes ?? USUAL_GRACE);
  const people = usePeopleForm(locale, data.restaurantId);
  const [added, setAdded] = useState<PanelStaff[]>([]);
  const handOver = useHandOver(locale, data.restaurantId);
  const [editing, setEditing] = useState<PanelStaff | null>(null);
  // Leaving while the phone still saves the door would open a page that asks for it again.
  const [placing, setPlacing] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const headings = useRef<(HTMLHeadingElement | null)[]>([]);

  const go = (to: number) => {
    setStep(to);
    // The next step starts at its heading, for the eye and for a screen reader.
    window.requestAnimationFrame(() => {
      headings.current[to]?.focus({ preventScroll: true });
      root.current?.scrollIntoView({ block: 'start' });
    });
  };

  const hours = draftHours(week);
  const saveHours = async () => {
    if (!hours) return;
    if (settings && sameHours(hours, settings.hours) && grace === settings.graceMinutes) return go(1);
    const answer = await run('hours', () =>
      attendanceRequest<{ settings: PanelSettings }>(data.restaurantId, 'settings', { method: 'PUT', body: { hours, graceMinutes: grace } }),
    );
    if (!answer) return;
    setSettings(answer.settings);
    router.refresh();
    go(1);
  };
  const savePeople = async () => {
    if (people.dirty) {
      const staff = await people.submit();
      if (!staff) return;
      setAdded((all) => [...all, ...staff]);
      router.refresh();
      // The next step shows how it goes; nobody has to wait for the mails.
      void handOver.start(staff, people.way);
    }
    go(2);
  };
  // The page that opens must already know the people and the place: until the
  // refreshed data is here it would ask for both again.
  const [finishing, setFinishing] = useState(false);
  const busy = state.busy !== null || people.busy || placing || finishing;
  const { leave } = useStepHistory({
    step,
    // Only back: a step forward is saved first, by its button.
    goTo: (to) => {
      if (to < step && !busy) go(to);
    },
  });
  const fresh = data.settings !== null && data.staffCount >= added.length && (!settings?.place || data.settings.place !== null);
  const close = useRef(onFinished);
  close.current = onFinished;
  useEffect(() => {
    if (!finishing) return;
    const done = () => {
      // Read from its top; on a computer a column scrolls, on a phone the window.
      for (let box: Element | null = root.current; box; box = box.parentElement) box.scrollTop = 0;
      // Going back from the page that opens must not find the steps again.
      void leave().then(() => close.current());
    };
    if (fresh) return done();
    const timer = window.setTimeout(done, 6_000);
    return () => window.clearTimeout(timer);
  }, [finishing, fresh, leave]);
  const [confirm, ask] = useConfirmDialog();
  const finish = () => {
    const end = () => {
      setFinishing(true);
      if (!fresh) router.refresh();
    };
    if (!handOver.unhanded) return end();
    const { title, body, confirm: yes, cancel } = a.handOver.notHanded;
    ask({ title, body, confirmLabel: yes, cancelLabel: cancel, onConfirm: end });
  };

  const next = [saveHours, savePeople, finish][step];

  return (
    <div ref={root} className="scroll-mt-20 lg:scroll-mt-4 space-y-5">
      <WizardSteps steps={w.steps.map((label) => ({ label }))} current={step} canSelect={(index) => index < step && !busy} onSelect={go} ariaLabel={w.label} locale={locale} />

      <div hidden={step !== 0}>
        <WizardPanel title={w.hoursTitle} description={w.hoursLead} headingId="setup-hours" headingRef={(el) => void (headings.current[0] = el)}>
          {/* Side by side only when the card itself is wide enough for the seven rows. */}
          <div className="@container">
            <div className="grid gap-x-14 @min-[720px]:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
              <HoursEditor locale={locale} value={week} onChange={setWeek} />
              <GraceChoice
                locale={locale}
                value={grace}
                onChange={setGrace}
                className="mt-5 border-t border-pn-line pt-5 @min-[720px]:mt-0 @min-[720px]:border-t-0 @min-[720px]:pt-3"
              />
            </div>
          </div>
        </WizardPanel>
      </div>

      <div hidden={step !== 1}>
        <WizardPanel title={w.peopleTitle} description={w.peopleLead} headingId="setup-people" headingRef={(el) => void (headings.current[1] = el)}>
          {added.length > 0 && (
            <div className="mb-5 border-b border-pn-line pb-4">
              <p className="text-[14px] font-medium text-pn-ink">{t.people.added(added.length)}</p>
              <ul className="pn-list mt-1">
                {added.map((person) => (
                  <li key={person.id} className="flex items-center gap-3 py-1.5">
                    <span className="min-w-0 flex-1 truncate text-[14px] text-pn-ink">
                      {person.name}
                      {person.title && <span className="text-pn-muted">, {person.title}</span>}
                    </span>
                    <StaffCode code={person.code} className="text-[16px]" />
                    <button type="button" className="bz-btn-icon-lg shrink-0" aria-label={t.editPerson(person.name)} onClick={() => setEditing(person)}>
                      <Pencil size={16} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <PeopleForm locale={locale} {...people.form} />
          <div className="mt-5 border-t border-pn-line pt-5">
            <WayChoice locale={locale} value={people.way} onChange={people.setWay} />
          </div>
        </WizardPanel>
      </div>

      {settings && (
        <div hidden={step !== 2}>
          {/* Their way in comes first: a password is shown only here. */}
          <div className={`grid gap-3 lg:grid-cols-2 lg:items-start ${handOver.items.length > 0 ? 'lg:grid-rows-[auto_1fr]' : ''}`}>
            {handOver.items.length > 0 && (
              <WizardPanel
                title={w.numbersTitle}
                description={a.handOver.lead[people.way]}
                headingId="setup-numbers"
                headingRef={(el) => void (headings.current[2] = el)}
                className="lg:col-start-2"
              >
                <HandOverList locale={locale} businessName={data.restaurantName} slug={data.slug} handOver={handOver} />
                <PrintSlipsButton
                  people={slipsOf(handOver.items, data.slug)}
                  businessName={data.restaurantName}
                  locale={locale}
                  disabled={handOver.working}
                  onPrinted={handOver.markPrinted}
                  className="bz-btn mt-3 inline-flex items-center justify-center max-sm:w-full"
                />
              </WizardPanel>
            )}
            <WizardPanel
              title={w.signTitle}
              headingId="setup-sign"
              headingRef={(el) => void (handOver.items.length === 0 && (headings.current[2] = el))}
              className="lg:col-start-1 lg:row-span-2 lg:row-start-1"
            >
              <PrintSign locale={locale} data={data} settings={settings}>
                <p>{t.door.fixed}</p>
              </PrintSign>
              <div className="mt-5 border-t border-pn-line pt-5">
                <NfcTag locale={locale} url={settings.nfcUrl} />
              </div>
            </WizardPanel>
            <WizardPanel title={w.placeTitle} description={w.placeLead} headingId="setup-place" className="lg:col-start-2">
              <PlacePicker
                locale={locale}
                restaurantId={data.restaurantId}
                place={settings.place}
                onBusy={setPlacing}
                onSaved={(place) => {
                  setSettings((now) => now && { ...now, place, geoCheck: true });
                  router.refresh();
                }}
              />
            </WizardPanel>
          </div>
        </div>
      )}

      <WizardFooter
        top={
          (state.failed.hours || (people.error && step === 1)) && (
            <>
              {state.failed.hours && <SaveNote state={state} keys={['hours']} locale={locale} />}
              {people.error && step === 1 && (
                <p role="alert" className="text-[13px] text-pn-negative">
                  {people.error}
                </p>
              )}
            </>
          )
        }
      >
        {step > 0 && (
          <button type="button" className={WIZARD_BACK_CLASS} disabled={busy} onClick={() => go(step - 1)}>
            {t.back}
          </button>
        )}
        <span className="hidden flex-1 px-2 text-[13px] text-pn-muted sm:block">{w.later[step]}</span>
        <button type="button" className={WIZARD_NEXT_CLASS} disabled={busy || (step === 0 && !hours)} onClick={() => void next()}>
          {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
          {step === 2 ? w.finish : t.next}
        </button>
      </WizardFooter>

      {confirm}
      {editing && settings && (
        <EditStaffDialog
          locale={locale}
          restaurantId={data.restaurantId}
          person={editing}
          businessHours={settings.hours}
          today={data.currentDay}
          onSaved={(person) => {
            setAdded((all) => all.map((other) => (other.id === person.id ? person : other)));
            handOver.correct(person);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
