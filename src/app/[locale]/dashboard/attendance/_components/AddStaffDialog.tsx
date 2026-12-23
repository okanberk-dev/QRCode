'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Modal } from '@/components/ui';
import type { AttendancePageData, PanelLocale, PanelStaff } from '@/lib/attendance-panel';
import { DayField } from './MonthCalendar';
import { PeopleForm, usePeopleForm } from './PeopleForm';
import { NumberList } from './SendNumber';
import { PrintSlipsButton } from './StaffSlips';
import { setupCopy } from './setup-copy';
import { BusyButton } from './setup-kit';
import { firstDayChoice } from './setup-text';

/** Add people, then hand out the numbers they were given. */
export default function AddStaffDialog({ locale, data, onClose }: { locale: PanelLocale; data: AttendancePageData; onClose: () => void }) {
  const t = setupCopy(locale);
  const router = useRouter();
  const people = usePeopleForm(locale, data.restaurantId);
  const [firstDay, setFirstDay] = useState(data.currentDay);
  const [added, setAdded] = useState<PanelStaff[] | null>(null);
  const form = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    // Straight to the first name; a phone would cover half the form with its keyboard.
    if (window.matchMedia('(pointer: fine)').matches) form.current?.querySelector<HTMLInputElement>('[data-field="name"]')?.focus();
  }, []);

  const save = async () => {
    const staff = await people.submit(firstDay === data.currentDay ? undefined : firstDay);
    if (!staff) return;
    setAdded(staff);
    router.refresh();
  };

  // What is being saved cannot be called off any more.
  const close = () => {
    if (!people.busy) onClose();
  };
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (added) ok.current?.focus();
  }, [added]);

  // One dialog for the form and for the numbers, so that closing it leads back to the button that opened it.
  return (
    <Modal
      title={added ? t.people.added(added.length) : t.people.add}
      onClose={close}
      size={added ? 620 : 760}
      closeGuard={() => !added && people.dirty && !people.busy}
      closeConfirm={t.leave}
      footer={
        added ? (
          <div className="flex w-full gap-2 sm:justify-end">
            <PrintSlipsButton people={added} businessName={data.restaurantName} locale={locale} className="bz-btn inline-flex items-center justify-center max-sm:flex-1 max-sm:!px-3" />
            <button ref={ok} type="button" className="bz-btn-primary max-sm:flex-1 max-sm:justify-center" onClick={onClose}>
              {t.ok}
            </button>
          </div>
        ) : (
          <div className="w-full">
            {people.error && (
              <p role="alert" className="mb-2 text-[13px] text-[#D92D20]">
                {people.error}
              </p>
            )}
            <div className="flex gap-2 sm:justify-end">
              <button type="button" className="bz-btn max-sm:flex-1" onClick={close} disabled={people.busy}>
                {t.cancel}
              </button>
              <BusyButton className="bz-btn-primary inline-flex items-center justify-center max-sm:flex-1" busy={people.busy} onClick={() => void save()}>
                {t.addButton}
              </BusyButton>
            </div>
          </div>
        )
      }
    >
      {added ? (
        <>
          <p className="mb-2 text-[14px] leading-[1.5] text-[#525252]">{t.people.addedLead}</p>
          <NumberList people={added} businessName={data.restaurantName} locale={locale} />
        </>
      ) : (
        // What is typed while it saves would be lost with the form.
        <fieldset ref={form} disabled={people.busy} className="min-w-0">
          <PeopleForm locale={locale} {...people.form} />
          <div className="mt-5 border-t border-pn-line pt-5">
            <DayField
              locale={locale}
              label={t.firstDay}
              hint={`${t.firstDayHint} ${t.firstDayForAll}`}
              value={firstDay}
              onChange={setFirstDay}
              {...firstDayChoice(data.currentDay)}
              today={data.currentDay}
            />
          </div>
        </fieldset>
      )}
    </Modal>
  );
}
