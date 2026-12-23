'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Modal } from '@/components/ui';
import type { AttendancePageData, PanelLocale, PanelStaff } from '@/lib/attendance-panel';
import { DayField } from './MonthCalendar';
import { PeopleForm, usePeopleForm } from './PeopleForm';
import { NumberList } from './SendNumber';
import { PrintSlipsButton } from './StaffSlips';
import { setupCopy } from './setup-copy';
import { firstDayChoice } from './setup-text';

/** Add people, then hand out the numbers they were given. */
export default function AddStaffDialog({ locale, data, onClose }: { locale: PanelLocale; data: AttendancePageData; onClose: () => void }) {
  const t = setupCopy(locale);
  const router = useRouter();
  const people = usePeopleForm(locale, data.restaurantId);
  const [firstDay, setFirstDay] = useState(data.currentDay);
  const [added, setAdded] = useState<PanelStaff[] | null>(null);
  const form = useRef<HTMLDivElement>(null);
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

  if (added) {
    return (
      <Modal
        key="added"
        title={t.people.added(added.length)}
        onClose={onClose}
        size={620}
        footer={
          <div className="flex w-full gap-2 sm:justify-end">
            <PrintSlipsButton people={added} businessName={data.restaurantName} locale={locale} className="bz-btn inline-flex items-center justify-center max-sm:flex-1 max-sm:!px-3" />
            <button type="button" className="bz-btn-primary max-sm:flex-1 max-sm:justify-center" onClick={onClose}>
              {t.ok}
            </button>
          </div>
        }
      >
        <p className="mb-2 text-[14px] leading-[1.5] text-[#525252]">{t.people.addedLead}</p>
        <NumberList people={added} businessName={data.restaurantName} locale={locale} />
      </Modal>
    );
  }

  // What is being saved cannot be called off any more.
  const close = () => {
    if (!people.busy) onClose();
  };

  return (
    <Modal
      key="form"
      title={t.people.add}
      onClose={close}
      size={760}
      closeGuard={() => people.dirty && !people.busy}
      closeConfirm={t.leave}
      footer={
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
            <button type="button" className="bz-btn-primary inline-flex items-center justify-center max-sm:flex-1" disabled={people.busy} onClick={() => void save()}>
              {people.busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              {t.addButton}
            </button>
          </div>
        </div>
      }
    >
      <div ref={form}>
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
      </div>
    </Modal>
  );
}
