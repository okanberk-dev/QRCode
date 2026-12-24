'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, Hash, KeyRound, LogOut, MoreHorizontal, Pencil, Search, Send, Trash2, UsersRound } from 'lucide-react';
import { EmptyState, PulseMenu, PulseMenuDivider, PulseMenuItem, useConfirmDialog } from '@/components/ui';
import type { AttendancePageData, PanelLocale, PanelStaff } from '@/lib/attendance-panel';
import { initialsOf, inviteMessage, whatsAppLink } from '@/lib/staff-words';
import AccessDialog, { StateMark } from './AccessDialog';
import { accessCopy, accessText } from './access-copy';
import AddStaffDialog from './AddStaffDialog';
import { attendanceRequest } from './attendance-client';
import { EditStaffDialog } from './EditStaffDialog';
import InviteManyDialog from './InviteManyDialog';
import { LeftDialog } from './LeftDialog';
import { afterMenuCloses, copyText, SaveNote, StaffCode, useSave } from './setup-kit';
import { setupCopy } from './setup-copy';
import { lastDayChoice, weekText } from './setup-text';
import { PrintSlipsButton } from './StaffSlips';

/** From here on a list is searched, not read. */
const SEARCH_FROM = 12;
/** Person, hours, panel, number for the door, what can be done. */
const ROW = 'gap-x-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.1fr)_104px_168px]';

export default function StaffTab({ locale, data }: { locale: PanelLocale; data: AttendancePageData }) {
  const t = setupCopy(locale);
  const a = accessCopy(locale);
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
  /** Whose way into the panel is open, by id: the dialog follows what it changes. */
  const [accessId, setAccessId] = useState<string | null>(null);
  const accessOf = staff.find((person) => person.id === accessId);
  const [inviting, setInviting] = useState<PanelStaff[] | null>(null);
  const [query, setQuery] = useState('');
  const [showLeft, setShowLeft] = useState(false);

  const here = staff.filter((person) => !person.archived);
  const left = staff.filter((person) => person.archived);
  /** Nobody has given them a way in, or it ran out. */
  const waiting = here.filter(({ access }) => access.state === 'none' || access.state === 'expired');
  const using = here.filter(({ access }) => access.state === 'in').length;
  const shown = useMemo(() => {
    const words = query.trim().toLocaleLowerCase('tr');
    if (!words) return here;
    return here.filter((person) => `${person.name} ${person.title ?? ''} ${person.code} ${person.email ?? ''}`.toLocaleLowerCase('tr').includes(words));
  }, [here, query]);

  const saved = (person: PanelStaff, text: string) => {
    // The answer of a save says nothing about the records and the panel; those of the page stay until it is read again.
    setStaff((all) => all.map((other) => (other.id === person.id ? { ...person, records: other.records, access: other.access } : other)));
    setNote(text);
    router.refresh();
  };

  const patch = async (person: PanelStaff, body: Record<string, unknown>, text: (next: PanelStaff) => string) => {
    setNote(null);
    const answer = await run('person', () => attendanceRequest<{ staff: PanelStaff }>(data.restaurantId, `staff/${person.id}`, { method: 'PATCH', body }));
    if (answer) saved(answer.staff, text(answer.staff));
  };

  const accessChanged = (person: PanelStaff) => setStaff((all) => all.map((other) => (other.id === person.id ? { ...other, email: person.email, access: person.access } : other)));

  /** Only the number for the door, for somebody who will not use the panel. */
  const sendNumber = async (person: PanelStaff) => {
    const message = inviteMessage(person, data.restaurantName, locale);
    if (person.phone) return void window.open(whatsAppLink(person.phone, message), '_blank', 'noopener');
    setNote((await copyText(message)) ? t.messageCopied : t.copyFailed);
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

  const inviteButton = (person: PanelStaff, className: string) => (
    <button type="button" className={`bz-btn whitespace-nowrap ${className}`} onClick={() => setAccessId(person.id)}>
      {a.invite}
      <span className="sr-only">, {person.name}</span>
    </button>
  );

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
            <div className="min-w-0 flex-1 basis-[180px]">
              <h2 id="att-staff-title" className="pn-card-title text-pn-ink">
                {t.headcount(here.length)}
              </h2>
              <p className="mt-0.5 text-[14px] text-[#666666]">{a.using(using, here.length)}</p>
            </div>
            {here.length >= SEARCH_FROM && (
              <label className="relative max-sm:order-last max-sm:w-full sm:w-[220px]">
                <span className="sr-only">{t.search}</span>
                <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#666666]" />
                <input type="search" className="bz-input w-full !pl-11" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t.search} />
              </label>
            )}
            <div className="flex gap-2 max-sm:w-full max-sm:flex-wrap">
              {waiting.length > 1 && (
                <button type="button" className="bz-btn inline-flex items-center justify-center max-sm:flex-1 max-sm:!px-4" onClick={() => setInviting(waiting)}>
                  <Send size={15} aria-hidden="true" />
                  {a.many.open(waiting.length)}
                </button>
              )}
              <PrintSlipsButton people={here} businessName={data.restaurantName} locale={locale} className="bz-btn inline-flex items-center justify-center max-sm:flex-1 max-sm:!px-4" />
            </div>
          </div>
          <Status note={note} state={state} locale={locale} />

          {shown.length === 0 ? (
            <p className="pt-5 text-[14px] text-[#737373]">{t.searchEmpty}</p>
          ) : (
            <>
            {/* Each cell says to a screen reader what it is; this is for the eye. */}
            <div aria-hidden="true" className={`${ROW} mt-5 hidden border-b border-pn-line pb-2 text-[13px] text-[#666666] lg:grid`}>
              <span>{t.columns.name}</span>
              <span>{t.columns.hours}</span>
              <span>{t.columns.panel}</span>
              <span>{t.columns.number}</span>
            </div>
            <ul className="pn-list max-lg:mt-3">
              {shown.map((person) => {
                const { access } = person;
                const invite = access.state === 'none' || access.state === 'expired';
                return (
                  <li
                    key={person.id}
                    className={`grid ${ROW} grid-cols-[minmax(0,1fr)_auto] items-center gap-y-1 py-3.5 lg:py-2.5`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <Initials name={person.name} />
                      <span className="min-w-0">
                        <span className="line-clamp-2 break-words text-[15px] font-medium leading-[1.35] text-pn-ink">{person.name}</span>
                        {/* On phones the hours stand under the name, where there is no column for them. */}
                        <span className="block truncate text-[13px] text-[#666666]">
                          {person.title}
                          <span className="block truncate lg:hidden">{hoursOf(person)}</span>
                        </span>
                      </span>
                    </span>
                    <span className="hidden truncate text-[14px] text-[#525252] lg:block">{hoursOf(person)}</span>
                    <span className="text-right lg:order-1 lg:text-left">
                      <span className="sr-only">{t.numberOf(person.name)} </span>
                      <StaffCode code={person.code} className="text-[19px]" />
                    </span>
                    {/* Where they stand opens what can be done about it. Phones have room for one of
                        the two: somebody nobody has invited gets the button in its place. */}
                    <span className="flex min-w-0 max-lg:pl-[52px]">
                      <button
                        type="button"
                        onClick={() => setAccessId(person.id)}
                        aria-label={`${a.of(person.name)}. ${accessText(access, locale)}`}
                        className={`-ml-2 min-h-[44px] min-w-0 max-w-full items-center gap-2 rounded-full px-2 text-left text-[14px] text-[#525252] transition-colors hover:text-pn-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent ${access.state === 'none' ? 'hidden lg:flex' : 'flex'}`}
                      >
                        <StateMark access={access} />
                        <span className="min-w-0 truncate">{accessText(access, locale)}</span>
                      </button>
                      {access.state === 'none' && inviteButton(person, 'lg:hidden')}
                    </span>
                    <span className="flex items-center justify-end gap-2 lg:order-2">
                      {invite && inviteButton(person, 'max-lg:hidden')}
                      <PulseMenu
                        trigger={
                          <button type="button" className="bz-btn-icon-lg shrink-0" aria-label={t.menuOf(person.name)}>
                            <MoreHorizontal size={18} aria-hidden="true" />
                          </button>
                        }
                      >
                        <PulseMenuItem icon={<KeyRound size={15} />} onSelect={() => afterMenuCloses(() => setAccessId(person.id))}>
                          {a.menu}
                        </PulseMenuItem>
                        <PulseMenuItem icon={<Pencil size={15} />} onSelect={() => afterMenuCloses(() => setEditing(person))}>
                          {t.edit}
                        </PulseMenuItem>
                        <PulseMenuDivider />
                        <PulseMenuItem icon={<Send size={15} />} onSelect={() => void sendNumber(person)}>
                          {t.sendNumber}
                        </PulseMenuItem>
                        <PulseMenuItem icon={<Hash size={15} />} onSelect={() => afterMenuCloses(() => askNewNumber(person))}>
                          {t.newNumber}
                        </PulseMenuItem>
                        <PulseMenuDivider />
                        <PulseMenuItem icon={<LogOut size={15} />} onSelect={() => afterMenuCloses(() => setLeavingId(person.id))}>
                          {t.left}
                        </PulseMenuItem>
                        <PulseMenuItem icon={<Trash2 size={15} />} danger onSelect={() => afterMenuCloses(() => askDelete(person))}>
                          {t.delete}
                        </PulseMenuItem>
                      </PulseMenu>
                    </span>
                  </li>
                );
              })}
            </ul>
            </>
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
      {inviting && <InviteManyDialog locale={locale} data={data} people={inviting} onClose={() => setInviting(null)} />}
      {accessOf && (
        <AccessDialog
          key={accessOf.id}
          locale={locale}
          business={data}
          person={accessOf}
          onChanged={accessChanged}
          onClose={() => {
            setAccessId(null);
            router.refresh();
          }}
        />
      )}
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
  return (
    <span aria-hidden="true" className="pn-row-icon !bg-[#F1F1F1] max-sm:!bg-white">
      {initialsOf(name)}
    </span>
  );
}
