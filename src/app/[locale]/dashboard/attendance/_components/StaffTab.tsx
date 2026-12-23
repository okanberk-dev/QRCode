'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, Hash, LogOut, MoreHorizontal, Pencil, Search, Trash2, UsersRound } from 'lucide-react';
import { EmptyState, PulseMenu, PulseMenuItem, useConfirmDialog } from '@/components/ui';
import type { AttendancePageData, PanelLocale, PanelStaff } from '@/lib/attendance-panel';
import AddStaffDialog from './AddStaffDialog';
import { attendanceRequest } from './attendance-client';
import { EditStaffDialog } from './EditStaffDialog';
import { LeftDialog } from './LeftDialog';
import { SendNumber } from './SendNumber';
import { afterMenuCloses, SaveNote, StaffCode, useSave } from './setup-kit';
import { setupCopy } from './setup-copy';
import { lastDayChoice, weekText } from './setup-text';
import { PrintSlipsButton } from './StaffSlips';

/** From here on a list is searched, not read. */
const SEARCH_FROM = 12;

export default function StaffTab({ locale, data }: { locale: PanelLocale; data: AttendancePageData }) {
  const t = setupCopy(locale);
  const router = useRouter();
  const [confirm, ask] = useConfirmDialog();
  const { state, run } = useSave(locale);
  // The answer of a save shows at once; the refreshed page follows.
  const [staff, setStaff] = useState<PanelStaff[]>(data.staff ?? []);
  useEffect(() => setStaff(data.staff ?? []), [data.staff]);
  const [note, setNote] = useState<string | null>(null);
  const [editing, setEditing] = useState<PanelStaff | null>(null);
  /** Leaves now, or has left and gets another last day. By id: the dialog follows the page. */
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const leaving = staff.find((person) => person.id === leavingId);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const [showLeft, setShowLeft] = useState(false);

  const here = staff.filter((person) => !person.archived);
  const left = staff.filter((person) => person.archived);
  const shown = useMemo(() => {
    const words = query.trim().toLocaleLowerCase('tr');
    if (!words) return here;
    return here.filter((person) => `${person.name} ${person.title ?? ''} ${person.code}`.toLocaleLowerCase('tr').includes(words));
  }, [here, query]);

  const saved = (person: PanelStaff, text: string) => {
    // The answer of a save says nothing about the records; those of the page stay until it is read again.
    setStaff((all) => all.map((other) => (other.id === person.id ? { ...person, records: other.records } : other)));
    setNote(text);
    router.refresh();
  };

  const patch = async (person: PanelStaff, body: Record<string, unknown>, text: (next: PanelStaff) => string) => {
    setNote(null);
    const answer = await run('person', () => attendanceRequest<{ staff: PanelStaff }>(data.restaurantId, `staff/${person.id}`, { method: 'PATCH', body }));
    if (answer) saved(answer.staff, text(answer.staff));
  };

  const askNewNumber = (person: PanelStaff) =>
    ask({
      title: t.newNumberTitle(person.name),
      body: t.newNumberBody(person.code),
      confirmLabel: t.newNumberDo,
      cancelLabel: t.cancel,
      onConfirm: () => patch(person, { newCode: true }, (next) => t.newNumberDone(next.name, next.code)),
    });
  const askDelete = (person: PanelStaff) =>
    ask({
      title: t.deleteTitle(person.name),
      body: person.archived ? t.deleteBody : `${t.deleteBody} ${t.deleteInstead}`,
      confirmLabel: t.delete,
      cancelLabel: t.cancel,
      variant: 'danger',
      onConfirm: async () => {
        setNote(null);
        const answer = await run('person', () => attendanceRequest<{ ok: true }>(data.restaurantId, `staff/${person.id}`, { method: 'DELETE' }));
        if (!answer) return;
        setStaff((all) => all.filter((other) => other.id !== person.id));
        setNote(t.deleteDone(person.name));
        router.refresh();
      },
    });

  const canChangeLastDay = (person: PanelStaff) => {
    const choice = lastDayChoice(person, data.currentDay);
    return choice !== null && choice.min < choice.max;
  };
  const hoursOf = (person: PanelStaff) => {
    // Somebody entered ahead: when they begin matters more than their hours.
    if (person.startedOn > data.currentDay) return t.startsOn(person.startedOn);
    return person.hours ? weekText(person.hours, locale) : t.businessHours;
  };

  return (
    <div className="space-y-2.5">
      {here.length === 0 ? (
        <section className="bz-card p-5 sm:p-6">
          <EmptyState
            icon={<UsersRound size={22} aria-hidden="true" />}
            title={t.emptyTitle}
            body={t.emptyBody}
            action={
              <button type="button" className="bz-btn" onClick={() => setAdding(true)}>
                {t.people.add}
              </button>
            }
          />
        </section>
      ) : (
        <section className="bz-card p-5 sm:p-6" aria-labelledby="att-staff-title">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <h2 id="att-staff-title" className="pn-card-title min-w-0 flex-1 text-pn-ink">
              {t.headcount(here.length)}
            </h2>
            {here.length >= SEARCH_FROM && (
              <label className="relative max-sm:order-last max-sm:w-full sm:w-[240px]">
                <span className="sr-only">{t.search}</span>
                <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#737373]" />
                <input type="search" className="bz-input w-full !pl-11" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t.search} />
              </label>
            )}
            <PrintSlipsButton people={here} businessName={data.restaurantName} locale={locale} label={t.printAllSlips} className="bz-btn inline-flex items-center max-sm:w-full max-sm:justify-center" />
          </div>
          <Status note={note} state={state} locale={locale} />

          {shown.length === 0 ? (
            <p className="pt-5 text-[14px] text-[#737373]">{t.searchEmpty}</p>
          ) : (
            <ul className="pn-list mt-3">
              {shown.map((person) => (
                <li
                  key={person.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2.5 py-3.5 sm:grid-cols-[minmax(0,1fr)_84px_auto] sm:py-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_84px_auto]"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Initials name={person.name} />
                    <span className="min-w-0">
                      <span className="line-clamp-2 break-words text-[14px] font-medium leading-[1.35] text-pn-ink">{person.name}</span>
                      {/* On phones the hours stand under the name, where there is no column for them. */}
                      <span className="block truncate text-[13px] text-[#737373]">
                        {person.title}
                        <span className="block truncate lg:hidden">{hoursOf(person)}</span>
                      </span>
                    </span>
                  </span>
                  <span className="hidden truncate text-[14px] text-[#525252] lg:block">{hoursOf(person)}</span>
                  <span className="text-right sm:text-left">
                    <span className="sr-only">{t.numberOf(person.name)} </span>
                    <StaffCode code={person.code} className="text-[20px]" />
                  </span>
                  <span className="flex items-center gap-2 max-sm:col-span-2">
                    <SendNumber person={person} businessName={data.restaurantName} locale={locale} className="max-sm:flex-1" />
                    <PulseMenu
                      trigger={
                        <button type="button" className="bz-btn-icon-lg shrink-0" aria-label={t.menuOf(person.name)}>
                          <MoreHorizontal size={18} aria-hidden="true" />
                        </button>
                      }
                    >
                      <PulseMenuItem icon={<Pencil size={15} />} onSelect={() => afterMenuCloses(() => setEditing(person))}>
                        {t.edit}
                      </PulseMenuItem>
                      <PulseMenuItem icon={<Hash size={15} />} onSelect={() => afterMenuCloses(() => askNewNumber(person))}>
                        {t.newNumber}
                      </PulseMenuItem>
                      <PulseMenuItem icon={<LogOut size={15} />} onSelect={() => afterMenuCloses(() => setLeavingId(person.id))}>
                        {t.left}
                      </PulseMenuItem>
                      <PulseMenuItem icon={<Trash2 size={15} />} danger onSelect={() => afterMenuCloses(() => askDelete(person))}>
                        {t.delete}
                      </PulseMenuItem>
                    </PulseMenu>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {left.length > 0 && (
        <section className="bz-card p-5 sm:p-6">
          <h2>
            <button
              type="button"
              aria-expanded={showLeft}
              aria-controls="att-left-list"
              onClick={() => setShowLeft((open) => !open)}
              className="flex min-h-[44px] w-full items-center justify-between gap-4 rounded-[14px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
            >
              <span className="text-[16px] font-medium text-pn-ink">{t.leftList(left.length)}</span>
              <ChevronDown size={18} aria-hidden="true" className={`shrink-0 transition-transform duration-200 ${showLeft ? 'rotate-180' : ''}`} />
            </button>
          </h2>
          {here.length === 0 && <Status note={note} state={state} locale={locale} />}
          <ul id="att-left-list" hidden={!showLeft} className="pn-list mt-2 [&[hidden]]:hidden">
            {left.map((person) => (
              <li key={person.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <span className="min-w-0 flex-1 basis-[160px]">
                  <span className="line-clamp-2 break-words text-[14px] font-medium leading-[1.35] text-pn-ink">{person.name}</span>
                  <span className="block truncate text-[13px] text-[#737373]">
                    {/* Entered ahead and never came: there was no last day. */}
                    {person.endedOn && person.endedOn >= person.startedOn ? t.lastDay(person.endedOn) : person.title}
                  </span>
                </span>
                <span className="flex gap-2 max-sm:w-full">
                  <button type="button" className="bz-btn max-sm:flex-1" disabled={state.busy !== null} onClick={() => void patch(person, { archived: false }, (next) => t.backDone(next.name))}>
                    {t.bringBack}
                  </button>
                  {canChangeLastDay(person) && (
                    <button type="button" className="bz-btn-icon-lg shrink-0" aria-label={t.changeLastDay(person.name)} title={t.lastDayLabel} onClick={() => setLeavingId(person.id)}>
                      <Pencil size={16} aria-hidden="true" />
                    </button>
                  )}
                  <button type="button" className="bz-btn-icon-lg shrink-0" aria-label={t.deletePerson(person.name)} onClick={() => askDelete(person)}>
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {editing && data.settings && (
        <EditStaffDialog
          locale={locale}
          restaurantId={data.restaurantId}
          person={editing}
          businessHours={data.settings.hours}
          today={data.currentDay}
          onSaved={(person) => saved(person, t.saved)}
          onClose={() => setEditing(null)}
        />
      )}
      {leaving && (
        <LeftDialog
          locale={locale}
          restaurantId={data.restaurantId}
          person={leaving}
          today={data.currentDay}
          onSaved={(person, out) => saved(person, leaving.archived ? t.saved : t.leftDone(person.name, out))}
          onClose={() => setLeavingId(null)}
        />
      )}
      {adding && <AddStaffDialog locale={locale} data={data} onClose={() => setAdding(false)} />}
      {confirm}
    </div>
  );
}

function Status({ note, state, locale }: { note: string | null; state: ReturnType<typeof useSave>['state']; locale: PanelLocale }) {
  if (state.failed.person) return <SaveNote state={state} keys={['person']} locale={locale} className="mt-2" />;
  return (
    <p role="status" className="mt-2 text-[14px] text-[#23863A] empty:hidden">
      {note}
    </p>
  );
}

function Initials({ name }: { name: string }) {
  const words = name.trim().split(/\s+/);
  const letters = `${words[0]?.charAt(0) ?? ''}${words.length > 1 ? words[words.length - 1].charAt(0) : ''}`;
  return (
    <span aria-hidden="true" className="pn-row-icon !bg-[#F1F1F1] max-sm:!bg-white">
      {letters.toLocaleUpperCase('tr')}
    </span>
  );
}
