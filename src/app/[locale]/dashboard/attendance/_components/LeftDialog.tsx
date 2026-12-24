'use client';

// "İşten ayrıldı": the person's last day, chosen among the days that can be
// one. The same dialog changes that day later, for somebody who has left.
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Modal } from '@/components/ui';
import type { PanelLocale, PanelStaff } from '@/lib/attendance-panel';
import { AttendanceRequestError, attendanceErrorText, attendanceRequest } from './attendance-client';
import { chosenDayText } from './attendance-copy';
import { DayField } from './MonthCalendar';
import { setupCopy } from './setup-copy';
import { BusyButton } from './setup-kit';
import { lastDayChoice } from './setup-text';

export function LeftDialog({
  locale,
  restaurantId,
  person,
  today,
  onSaved,
  onClose,
}: {
  locale: PanelLocale;
  restaurantId: string;
  person: PanelStaff;
  today: string;
  /** `out` = "17:02" when they were still inside and were checked out with it. */
  onSaved: (person: PanelStaff, out: string | null) => void;
  onClose: () => void;
}) {
  const t = setupCopy(locale);
  const router = useRouter();
  const choice = lastDayChoice(person, today);
  const [picked, setPicked] = useState<string | null>(null);
  // The page may have been read again since: a day that can be the last one no more gives way.
  const day = choice && (picked && picked >= choice.min && picked <= choice.max ? picked : choice.usual);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const records = person.archived ? null : person.records;
  const open = records?.insideSince ? t.leftInside(records.insideSince) : records?.forgottenSince ? t.leftForgotten(records.forgottenSince) : null;

  const save = async () => {
    if (person.archived && day === person.endedOn) return onClose();
    setBusy(true);
    setError(null);
    try {
      const answer = await attendanceRequest<{ staff: PanelStaff; checkedOutAt?: string | null }>(restaurantId, `staff/${person.id}`, {
        method: 'PATCH',
        body: { ...(person.archived ? {} : { archived: true }), ...(day ? { endedOn: day } : {}) },
      });
      onSaved(answer.staff, answer.checkedOutAt ?? null);
      onClose();
    } catch (err) {
      // They came in since the page was opened, or it is another day by now.
      const changed = err instanceof AttendanceRequestError && err.code === 'BAD_DAY';
      setError(changed ? t.leftChanged : attendanceErrorText(err, locale));
      setBusy(false);
      if (changed) router.refresh();
    }
  };
  // What is being saved cannot be called off any more.
  const close = () => {
    if (!busy) onClose();
  };

  return (
    <Modal
      title={person.archived ? person.name : t.leftTitle(person.name)}
      onClose={close}
      size={480}
      footer={
        <div className="w-full">
          {error && (
            <p role="alert" className="mb-2 text-[13px] text-pn-negative">
              {error}
            </p>
          )}
          <div className="flex gap-2 sm:justify-end">
            <button type="button" className="bz-btn max-sm:flex-1" onClick={close} disabled={busy}>
              {t.cancel}
            </button>
            <BusyButton className="bz-btn-primary inline-flex items-center justify-center max-sm:flex-1" busy={busy} onClick={() => void save()}>
              {person.archived ? t.save : t.left}
            </BusyButton>
          </div>
        </div>
      }
    >
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        {!person.archived && <p className="text-[14px] leading-[1.55] text-pn-muted">{t.leftBody}</p>}
        {open && <p className="rounded-[14px] bg-pn-warn-soft px-4 py-3 text-[14px] leading-[1.45] text-pn-ink">{open}</p>}
        {choice &&
          day &&
          (choice.min === choice.max ? (
            // They were here today: no other day can be the last one.
            <p className="text-[14px] text-pn-ink">
              {t.lastDayLabel}: <span className="font-medium">{chosenDayText(day, today, locale)}</span>
            </p>
          ) : (
            <DayField locale={locale} label={t.lastDayLabel} hint={t.lastDayHint} value={day} onChange={setPicked} min={choice.min} max={choice.max} today={today} />
          ))}
      </fieldset>
    </Modal>
  );
}
