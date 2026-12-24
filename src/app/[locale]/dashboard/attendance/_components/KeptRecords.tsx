'use client';

// While the module is off the records stay with the employer (CLAUDE.md §68):
// any month can be downloaded, and a person can be deleted when they ask for it.
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { useConfirmDialog } from '@/components/ui';
import type { PanelLocale, PanelStaff, ReportView } from '@/lib/attendance-panel';
import { attendanceRequest } from './attendance-client';
import { COPY } from './attendance-copy';
import { DownloadButton } from './DownloadButton';
import PeriodStepper from './PeriodStepper';
import { SaveNote, useSave } from './setup-kit';
import { setupCopy } from './setup-copy';

export default function KeptRecords({
  locale,
  restaurantId,
  view,
  staff,
  onError,
}: {
  locale: PanelLocale;
  restaurantId: string;
  view: ReportView;
  /** Everyone with records, people who left too. */
  staff: PanelStaff[];
  onError: (text: string | null) => void;
}) {
  const t = setupCopy(locale);
  const router = useRouter();
  const [confirm, ask] = useConfirmDialog();
  const { state, run } = useSave(locale);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // Off the list at once; the refreshed page follows.
  const [deleted, setDeleted] = useState<readonly string[]>([]);
  const people = staff.filter((person) => !deleted.includes(person.id));

  const askDelete = (person: PanelStaff) =>
    ask({
      title: t.deleteTitle(person.name),
      body: t.deleteBody,
      confirmLabel: t.delete,
      cancelLabel: t.cancel,
      variant: 'danger',
      onConfirm: async () => {
        setNote(null);
        const answer = await run('person', () => attendanceRequest<{ ok: true }>(restaurantId, `staff/${person.id}`, { method: 'DELETE' }));
        if (!answer) return;
        setDeleted((ids) => [...ids, person.id]);
        setNote(t.deleteDone(person.name));
        router.refresh();
      },
    });

  return (
    <>
      <section className="bz-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <h2 className="pn-card-title min-w-0 flex-1">{COPY[locale].recordsKept}</h2>
        <PeriodStepper locale={locale} restaurantId={restaurantId} view={view} />
        <DownloadButton locale={locale} restaurantId={restaurantId} view={view} onError={onError} className="max-sm:justify-center" />
      </section>

      <section className="bz-card px-5 py-3 sm:px-6">
        <h2>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="att-kept-list"
            onClick={() => setOpen(!open)}
            className="flex min-h-[44px] w-full items-center justify-between gap-4 rounded-[14px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
          >
            <span className="text-[16px] font-medium text-pn-ink">{t.kept.people(people.length)}</span>
            <ChevronDown size={18} aria-hidden="true" className={`shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
          </button>
        </h2>
        {state.failed.person ? (
          <SaveNote state={state} keys={['person']} locale={locale} className="pb-2" />
        ) : (
          <p role="status" className="pb-2 text-[14px] text-pn-positive empty:hidden">
            {note}
          </p>
        )}
        <div id="att-kept-list" hidden={!open} className="pb-2 [&[hidden]]:hidden">
          <p className="text-[14px] leading-[1.5] text-pn-muted">{t.kept.lead}</p>
          <ul className="mt-2 grid gap-x-10 lg:grid-cols-2">
            {people.map((person) => (
              <li key={person.id} className="flex items-center gap-3 border-t border-pn-line">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] text-pn-ink" title={person.name}>
                    {person.name}
                  </span>
                  {person.archived && person.endedOn && <span className="block text-[13px] leading-[1.3] text-pn-muted">{t.lastDay(person.endedOn)}</span>}
                </span>
                <button
                  type="button"
                  aria-label={t.deletePerson(person.name)}
                  disabled={state.busy !== null}
                  onClick={() => askDelete(person)}
                  className="-mr-3 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full px-3 text-[14px] text-pn-muted transition-colors duration-200 hover:text-pn-negative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent disabled:opacity-50"
                >
                  {t.delete}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
      {confirm}
    </>
  );
}
