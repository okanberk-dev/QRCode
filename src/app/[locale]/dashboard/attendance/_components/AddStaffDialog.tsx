'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Modal } from '@/components/ui';
import type { AttendancePageData, PanelLocale } from '@/lib/attendance-panel';
import { accessCopy } from './access-copy';
import { HandOverList, slipsOf, useHandOver, WayChoice } from './HandOver';
import { DayField } from './MonthCalendar';
import { PeopleForm, usePeopleForm } from './PeopleForm';
import { PrintSlipsButton } from './StaffSlips';
import { setupCopy } from './setup-copy';
import { BusyButton } from './setup-kit';
import { firstDayChoice } from './setup-text';

/** Add people and hand everybody their way in: an invitation, a password or only the number for the door. */
export default function AddStaffDialog({ locale, data, onClose }: { locale: PanelLocale; data: AttendancePageData; onClose: () => void }) {
  const t = setupCopy(locale);
  const a = accessCopy(locale);
  const router = useRouter();
  const people = usePeopleForm(locale, data.restaurantId);
  const handOver = useHandOver(locale, data.restaurantId);
  const [firstDay, setFirstDay] = useState(data.currentDay);
  const [added, setAdded] = useState(0);
  const form = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    // Straight to the first name; a phone would cover half the form with its keyboard.
    if (window.matchMedia('(pointer: fine)').matches) form.current?.querySelector<HTMLInputElement>('[data-field="name"]')?.focus();
  }, []);

  const save = async () => {
    const staff = await people.submit(firstDay === data.currentDay ? undefined : firstDay);
    if (!staff) return;
    setAdded(staff.length);
    router.refresh();
    await handOver.start(staff, people.way);
    router.refresh();
  };

  // What is being saved cannot be called off any more.
  const close = () => {
    if (people.busy) return;
    people.forget();
    onClose();
  };
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (added) ok.current?.focus();
  }, [added]);

  // One dialog for the form and for what comes after it, so that closing it leads back to the button that opened it.
  return (
    <Modal
      title={added ? t.people.added(added) : t.people.add}
      onClose={close}
      size={760}
      closeGuard={() => (added ? handOver.unhanded : people.dirty && !people.busy)}
      closeConfirm={added ? a.handOver.notHanded : t.leave}
      footer={
        added ? (
          <div className="flex w-full gap-2 sm:justify-end">
            <PrintSlipsButton
              people={slipsOf(handOver.items, data.slug)}
              businessName={data.restaurantName}
              locale={locale}
              disabled={handOver.working}
              onPrinted={handOver.markPrinted}
              className="bz-btn inline-flex items-center justify-center max-sm:flex-1 max-sm:!px-3"
            />
            <button ref={ok} type="button" className="bz-btn-primary max-sm:flex-1 max-sm:justify-center" onClick={onClose}>
              {t.ok}
            </button>
          </div>
        ) : (
          <div className="w-full">
            {people.error && (
              <p role="alert" className="mb-2 text-[13px] text-pn-negative">
                {people.error}
              </p>
            )}
            <div className="flex gap-2 sm:justify-end">
              <button type="button" className="bz-btn max-sm:!px-4" onClick={close} disabled={people.busy}>
                {t.cancel}
              </button>
              <BusyButton className="bz-btn-primary inline-flex items-center justify-center max-sm:flex-1" busy={people.busy} onClick={() => void save()}>
                {a.choice.submit[people.way]}
              </BusyButton>
            </div>
          </div>
        )
      }
    >
      {added ? (
        <>
          <p className="mb-2 max-w-[62ch] text-[14px] leading-[1.5] text-pn-muted">{a.handOver.lead[people.way]}</p>
          <HandOverList locale={locale} businessName={data.restaurantName} slug={data.slug} handOver={handOver} />
        </>
      ) : (
        // What is typed while it saves would be lost with the form.
        <fieldset ref={form} disabled={people.busy} className="min-w-0">
          <PeopleForm locale={locale} {...people.form} />
          <div className="mt-5 border-t border-pn-line pt-5">
            <WayChoice locale={locale} value={people.way} onChange={people.setWay} />
          </div>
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
