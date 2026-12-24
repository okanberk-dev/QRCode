'use client';

// "Vardiya planı": the week, one row a person (CLAUDE.md §68). Pick a shift
// and tap the days; without one a tap opens the day. Every tap saves itself
// (plan-edits). Days that are off anyway (closed, sick, not here yet) cannot
// be planned.
import { useEffect, useState } from 'react';
import { CalendarClock, Copy, Pencil, Plus, Printer, Send, Undo2 } from 'lucide-react';
import { EmptyState, InfoTip } from '@/components/ui';
import { clockText, dayMinutes, overtimeMinutes, workMinutes, type OvertimeRule, type ShiftType } from '@/lib/attendance';
import type { PanelLocale, PlanHours, PlanPerson, PlanView } from '@/lib/attendance-panel';
import { dayLongText, dayNumber, periodText, weekdayShort } from './attendance-copy';
import PeriodStepper from './PeriodStepper';
import PlanDayDialog from './PlanDayDialog';
import PlanShareDialog from './PlanShareDialog';
import ShiftTypesDialog from './ShiftTypesDialog';
import { PrintSheet, usePrinting } from './print-sheet';
import { hoursTotalText, planCopy, planHoursText } from './plan-copy';
import { samePlan, usePlanEdits, type PlanEdit } from './plan-edits';

interface Props {
  locale: PanelLocale;
  restaurantId: string;
  restaurantName: string;
  view: PlanView;
  shiftTypes: ShiftType[];
  overtime: OvertimeRule;
  onAddStaff: () => void;
}

/** What a tap writes: a ready shift by its place in the list, no work, or the usual hours. */
type Brush = number | 'off' | 'usual' | null;

const CHIP =
  'inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[14px] font-medium tabular-nums transition-[background-color,color,transform] duration-200 active:scale-[.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-2 sm:min-h-10';

export default function PlanTab({ locale, restaurantId, restaurantName, view, shiftTypes, overtime, onAddStaff }: Props) {
  const t = planCopy(locale);
  const { change, setOn, hoursOf, status, retry } = usePlanEdits(restaurantId, locale);
  const [chosen, setBrush] = useState<Brush>(null);
  const [dialog, setDialog] = useState<'shifts' | 'share' | { personId: string; index: number } | null>(null);
  /** How the days were before the last action. */
  const [before, setBefore] = useState<PlanEdit[] | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const printing = usePrinting();

  // A shift that was deleted in the meantime writes nothing.
  const brush = typeof chosen === 'number' && !shiftTypes[chosen] ? null : chosen;
  const brushHours: PlanHours | null = typeof brush === 'number' ? [shiftTypes[brush].start, shiftTypes[brush].end] : brush === 'off' ? 'off' : null;
  const brushName = typeof brush === 'number' ? shiftTypes[brush].name : brush === 'off' ? t.off : t.usual;

  const closedDay = (day: string) => view.holidays.includes(day);
  const fixed = (person: PlanPerson, index: number) => {
    const day = person.days[index];
    return closedDay(day.day) || day.leave !== null || day.before;
  };
  const failed = typeof status === 'object' ? status.error : null;
  const note = failed ?? said ?? (status === 'saving' ? t.saving : status === 'saved' ? t.saved : null);
  /** Below lg the note floats over the cards, within reach of the thumb: it leaves by itself. */
  const [rested, setRested] = useState(true);
  useEffect(() => {
    if (!note && !before) return;
    setRested(false);
    if (failed) return;
    const id = window.setTimeout(() => setRested(true), 8000);
    return () => window.clearTimeout(id);
  }, [note, before, failed]);

  const typeOf = (hours: PlanHours) => (hours === 'off' ? null : (shiftTypes.find((type) => type.start === hours[0] && type.end === hours[1])?.name ?? null));

  /** Writes days and remembers how they were; nothing is sent for days that stay the same. */
  const write = (cells: { person: PlanPerson; index: number; hours: PlanHours | null }[]): number => {
    const changed = cells.filter(({ person, index, hours }) => !fixed(person, index) && !samePlan(setOn(person, index), hours));
    if (changed.length === 0) return 0;
    setBefore(changed.map(({ person, index }) => ({ staffId: person.id, day: person.days[index].day, hours: setOn(person, index) })));
    change(changed.map(({ person, index, hours }) => ({ staffId: person.id, day: person.days[index].day, hours })));
    return changed.length;
  };
  const tap = (person: PlanPerson, index: number) => {
    setSaid(null);
    if (brush === null) setDialog({ personId: person.id, index });
    else write([{ person, index, hours: brushHours }]);
  };
  const fill = (person: PlanPerson) => {
    setSaid(null);
    const ahead = person.days.flatMap((day, index) => (day.day >= view.today && !fixed(person, index) ? [index] : []));
    const working = ahead.filter((index) => hoursOf(person, index) !== 'off');
    write((working.length > 0 ? working : ahead).map((index) => ({ person, index, hours: brushHours })));
  };
  const copyWeek = () => {
    const changed = write(
      view.people.flatMap((person) => person.days.flatMap((day, index) => (day.day >= view.today ? [{ person, index, hours: person.lastWeek[index] }] : []))),
    );
    setSaid(t.copied(changed));
  };
  const undo = () => {
    if (before) change(before);
    setBefore(null);
    setSaid(null);
  };

  const total = (person: PlanPerson): { minutes: number; over: number } => {
    const minutes = person.days.reduce((sum, _day, index) => {
      const hours = hoursOf(person, index);
      return fixed(person, index) || hours === 'off' ? sum : sum + workMinutes(dayMinutes({ start: hours[0], end: hours[1] }), 0, overtime);
    }, 0);
    return { minutes, over: overtimeMinutes(minutes, overtime) };
  };
  const working = (index: number) => view.people.filter((person) => !fixed(person, index) && hoursOf(person, index) !== 'off').length;

  /** What stands in a day. */
  const words = (person: PlanPerson, index: number): { text: string; second: string | null; quiet: boolean; set: boolean } => {
    const day = person.days[index];
    if (closedDay(day.day)) return { text: t.holiday, second: null, quiet: true, set: false };
    if (day.before) return { text: t.before, second: null, quiet: true, set: false };
    if (day.leave) return { text: day.leave === 'sick' ? t.sick : t.leave, second: null, quiet: true, set: false };
    const hours = hoursOf(person, index);
    const set = setOn(person, index) !== null;
    return { text: planHoursText(hours, locale), second: set ? typeOf(hours) : null, quiet: hours === 'off' || !set, set };
  };
  const label = (person: PlanPerson, index: number) => {
    const { text, second } = words(person, index);
    return `${person.name}, ${dayLongText(person.days[index].day, locale)}: ${[text, second].filter(Boolean).join(', ')}`;
  };

  const cell = (person: PlanPerson, index: number, small: boolean) => {
    const { text, second, quiet, set } = words(person, index);
    const [from, to] = text.split(' – ');
    return (
      <button
        type="button"
        disabled={fixed(person, index)}
        onClick={() => tap(person, index)}
        aria-label={label(person, index)}
        className={`flex h-full min-h-[64px] w-full flex-col justify-center rounded-[14px] max-lg:justify-start px-2.5 py-1.5 text-left text-[14px] leading-[1.3] tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent disabled:cursor-default ${
          set ? 'bg-pn-accent-soft enabled:hover:bg-[#E6F5B4]' : 'bg-pn-canvas enabled:hover:bg-[#EDEDED] max-sm:bg-white'
        } ${quiet ? 'text-pn-muted' : 'font-medium text-pn-ink'}`}
      >
        {small && (
          <span className="mb-0.5 text-[12px] font-normal text-pn-muted">
            {weekdayShort(person.days[index].day, locale)} {dayNumber(person.days[index].day)}
          </span>
        )}
        <span>{from}</span>
        {to && <span>{to}</span>}
        {second && <span className="truncate text-[12px] font-normal text-pn-muted">{second}</span>}
      </button>
    );
  };
  const name = (person: PlanPerson) => {
    const text = (
      <>
        <span className="line-clamp-2 break-words text-[14px] font-medium leading-[1.3] text-pn-ink">{person.name}</span>
        {person.title && <span className="block truncate text-[12px] font-normal text-pn-muted">{person.title}</span>}
      </>
    );
    if (brush === null) return <div>{text}</div>;
    return (
      <button
        type="button"
        onClick={() => fill(person)}
        aria-label={t.wholeWeek(person.name, brushName)}
        className="min-h-11 w-full rounded-[12px] text-left underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
      >
        {text}
      </button>
    );
  };
  const sum = (person: PlanPerson) => {
    const { minutes, over } = total(person);
    return (
      <>
        <span className={`block whitespace-nowrap text-[14px] tabular-nums ${minutes > 0 ? 'font-medium text-pn-ink' : 'text-pn-muted'}`}>{hoursTotalText(minutes, locale)}</span>
        {over > 0 && <span className="block whitespace-nowrap text-[12px] tabular-nums text-pn-negative">{t.over(hoursTotalText(over, locale))}</span>}
      </>
    );
  };

  const chip = (value: Exclude<Brush, null>, text: string, times?: string) => (
    <button
      key={String(value)}
      type="button"
      aria-pressed={brush === value}
      onClick={() => setBrush(brush === value ? null : value)}
      className={`${CHIP} ${brush === value ? 'bg-pn-accent text-white' : 'bg-pn-canvas text-pn-ink hover:bg-[#EDEDED] max-sm:bg-[var(--pn-row-icon-bg)] sm:max-lg:bg-white'}`}
    >
      {text}
      {times && <span className={`font-normal ${brush === value ? 'text-white/75' : 'text-pn-muted'}`}>{times}</span>}
    </button>
  );

  const steps = <PeriodStepper locale={locale} restaurantId={restaurantId} tab="plan" view={{ ...view, period: 'week' }} />;
  if (view.people.length === 0) {
    return (
      <div className="space-y-2.5">
        <div className="pb-1.5">{steps}</div>
        <EmptyState
          icon={<CalendarClock size={22} />}
          title={t.nobody}
          body={t.nobodyBody}
          action={
            <button type="button" className="bz-btn-primary" onClick={onAddStaff}>
              {locale === 'tr' ? 'Personel ekle' : 'Add staff'}
            </button>
          }
        />
      </div>
    );
  }

  const opened = dialog !== null && typeof dialog === 'object' ? view.people.find((person) => person.id === dialog.personId) : undefined;
  const canCopy = view.to >= view.today && view.people.some((person) => person.lastWeek.some((hours) => hours !== null));

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2 pb-1.5">
        {steps}
        <div className="flex gap-2 max-sm:w-full max-sm:flex-wrap sm:ml-auto">
          {canCopy && (
            <button type="button" className="bz-btn max-sm:flex-1 max-sm:justify-center" onClick={copyWeek}>
              <Copy size={16} aria-hidden="true" />
              {t.copyWeek}
            </button>
          )}
          <button type="button" className="bz-btn max-sm:flex-1 max-sm:justify-center" onClick={() => window.print()}>
            <Printer size={16} aria-hidden="true" />
            {t.print}
          </button>
          <button type="button" className="bz-btn max-sm:flex-1 max-sm:justify-center" onClick={() => setDialog('share')}>
            <Send size={16} aria-hidden="true" />
            {t.share}
          </button>
        </div>
      </div>

      {/* Below lg the section has no box of its own: the shifts then stay in sight over the cards of all people. */}
      <section className="max-lg:contents lg:rounded-[24px] lg:bg-white lg:p-6" aria-labelledby="attendance-plan">
        <h2 id="attendance-plan" className="pn-card-title">
          {t.title}
        </h2>
        <p className="mt-1 max-w-[68ch] text-[14px] leading-[1.5] text-pn-muted">{brush === null ? t.lead : t.leadBrush}</p>
        <div
          className="no-scrollbar flex gap-2 max-lg:sticky max-lg:top-[71px] max-lg:z-20 max-lg:-mx-4 max-lg:mb-2 max-lg:mt-3 max-lg:overflow-x-auto max-lg:bg-pn-canvas max-lg:px-4 max-lg:py-2 max-sm:bg-white sm:max-lg:-mx-7 sm:max-lg:px-7 lg:mt-4 lg:flex-wrap"
          role="group"
          aria-label={t.paletteLabel}
        >
          {shiftTypes.map((type, index) => chip(index, type.name, `${clockText(type.start)} – ${clockText(type.end)}`))}
          {chip('off', t.off)}
          {chip('usual', t.usual)}
          <button type="button" className={`${CHIP} text-pn-muted underline-offset-4 hover:underline`} onClick={() => setDialog('shifts')}>
            {shiftTypes.length > 0 ? <Pencil size={15} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
            {shiftTypes.length > 0 ? t.editShifts : t.addShift}
          </button>
        </div>
        <p role="status" className="sr-only">
          {note}
        </p>
        <div
          className={`flex items-center gap-x-4 text-[13px] max-lg:fixed max-lg:inset-x-4 max-lg:bottom-[calc(var(--dash-bottom-nav-h)+12px)] max-lg:z-30 max-lg:mx-auto max-lg:min-h-[52px] max-lg:w-fit max-lg:rounded-[26px] max-lg:bg-pn-ink max-lg:py-2 max-lg:pl-5 max-lg:pr-2 max-lg:text-white lg:mt-3 lg:min-h-9 lg:text-pn-muted ${rested ? 'max-lg:invisible' : 'max-lg:animate-[bz-fade-in_220ms_ease_both]'}`}
        >
          {note && (
            <p aria-hidden="true" className={`max-lg:pr-3 ${failed ? 'lg:text-pn-negative' : ''}`}>
              {note}
            </p>
          )}
          {failed ? (
            <button type="button" className="bz-btn bz-btn-sm shrink-0" onClick={retry}>
              {t.retry}
            </button>
          ) : (
            before && (
              <button type="button" className="bz-btn bz-btn-sm shrink-0" onClick={undo}>
                <Undo2 size={14} aria-hidden="true" />
                {t.undo}
              </button>
            )
          )}
        </div>

        <div className="mt-2 hidden overflow-x-auto lg:block">
          <table className="w-full min-w-[860px] table-fixed border-collapse">
            <colgroup>
              <col className="w-[170px]" />
              {view.days.map((day) => (
                <col key={day} />
              ))}
              <col className="w-[104px]" />
            </colgroup>
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 z-[1] bg-white pb-2 text-left text-[13px] font-normal text-pn-muted">
                  {t.person}
                </th>
                {view.days.map((day) => (
                  <th key={day} scope="col" className={`px-2.5 pb-2 text-left text-[13px] ${day === view.today ? 'font-medium text-pn-ink' : 'font-normal text-pn-muted'}`}>
                    {weekdayShort(day, locale)} {dayNumber(day)}
                  </th>
                ))}
                <th scope="col" className="pb-2 pl-3 text-right text-[13px] font-normal text-pn-muted">
                  <span className="inline-flex items-center gap-1">
                    {t.planned}
                    {overtime.weekHours > 0 && <InfoTip text={t.overInfo(overtime.weekHours)} label={t.planned} isTr={locale === 'tr'} />}
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {view.people.map((person) => (
                <tr key={person.id}>
                  <th scope="row" className="sticky left-0 z-[1] bg-white py-1 pr-3 text-left align-middle font-normal">
                    {name(person)}
                  </th>
                  {person.days.map((day, index) => (
                    <td key={day.day} className="p-0.5 align-middle">
                      {cell(person, index, false)}
                    </td>
                  ))}
                  <td className="py-1 pl-3 text-right align-middle">{sum(person)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="text-[13px] tabular-nums text-pn-muted">
                <th scope="row" className="sticky left-0 z-[1] bg-white pt-3 text-left font-normal">
                  {t.working}
                </th>
                {view.days.map((day, index) => (
                  <td key={day} className="px-3 pt-3 font-medium text-pn-ink">
                    {closedDay(day) ? <span className="font-normal text-pn-muted">0</span> : working(index)}
                  </td>
                ))}
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <ul className="space-y-2.5 lg:hidden">
        {view.people.map((person) => (
          <li key={person.id} className="bz-card p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">{name(person)}</div>
              <div className="shrink-0 text-right">{sum(person)}</div>
            </div>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">{person.days.map((day, index) => <div key={day.day}>{cell(person, index, true)}</div>)}</div>
          </li>
        ))}
      </ul>

      {opened && typeof dialog === 'object' && dialog && (
        <PlanDayDialog
          locale={locale}
          name={opened.name}
          day={opened.days[dialog.index]}
          set={setOn(opened, dialog.index)}
          shiftTypes={shiftTypes}
          onSave={(hours) => {
            write([{ person: opened, index: dialog.index, hours }]);
            setDialog(null);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'shifts' && <ShiftTypesDialog locale={locale} restaurantId={restaurantId} shiftTypes={shiftTypes} onClose={() => setDialog(null)} />}
      {dialog === 'share' && <PlanShareDialog locale={locale} view={view} businessName={restaurantName} hoursOf={hoursOf} onClose={() => setDialog(null)} />}

      {printing && (
        <PrintSheet>
          <h1 className="text-[20px] font-medium leading-[1.25]">{t.printTitle(restaurantName)}</h1>
          <p className="mb-4 mt-0.5 text-[13px] text-pn-muted">
            {periodText({ period: 'week', from: view.from, to: view.to }, locale)} {view.to.slice(0, 4)}
          </p>
          <table className="w-full border-collapse text-[13px] leading-[1.35] tabular-nums">
            <thead>
              <tr>
                <th className="pb-2 text-left font-normal text-pn-muted">{t.person}</th>
                {view.days.map((day) => (
                  <th key={day} className="px-2 pb-2 text-left font-normal text-pn-muted">
                    {weekdayShort(day, locale)} {dayNumber(day)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {view.people.map((person) => (
                <tr key={person.id} className="border-t border-pn-line" style={{ breakInside: 'avoid' }}>
                  <th className="w-[44mm] py-2 pr-3 text-left align-top font-medium">{person.name}</th>
                  {person.days.map((day, index) => (
                    <td key={day.day} className="px-2 py-2 align-top">
                      {/* Hangs on the wall: who is ill is not written there. */}
                      {day.leave ? t.offShort : words(person, index).text}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </PrintSheet>
      )}
    </div>
  );
}
