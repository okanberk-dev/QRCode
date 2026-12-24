'use client';

import { useState } from 'react';
import { APSwitch, Field, Modal } from '@/components/ui';
import { ATTENDANCE_LIMITS } from '@/lib/attendance';
import type { PanelLocale, PanelSettings, PanelStaff } from '@/lib/attendance-panel';
import { staffPhone, staffPhoneText } from '@/lib/attendance-phone';
import { staffEmail } from '@/lib/staff-access';
import { AttendanceRequestError, attendanceErrorText, attendanceRequest } from './attendance-client';
import { HoursEditor } from './HoursEditor';
import { DayField } from './MonthCalendar';
import { setupCopy } from './setup-copy';
import { BusyButton } from './setup-kit';
import { draftHours, firstDayChoice, sameHours, weekDraft } from './setup-text';

export function EditStaffDialog({
  locale,
  restaurantId,
  person,
  businessHours,
  today,
  onSaved,
  onClose,
}: {
  locale: PanelLocale;
  restaurantId: string;
  person: PanelStaff;
  /** What a person without own hours works; the start of their own hours. */
  businessHours: PanelSettings['hours'];
  today: string;
  onSaved: (person: PanelStaff) => void;
  onClose: () => void;
}) {
  const t = setupCopy(locale);
  const [name, setName] = useState(person.name);
  const [title, setTitle] = useState(person.title ?? '');
  const [phone, setPhone] = useState(staffPhoneText(person.phone));
  const [email, setEmail] = useState(person.email ?? '');
  const [taken, setTaken] = useState(false);
  const [startedOn, setStartedOn] = useState(person.startedOn);
  const [own, setOwn] = useState(person.hours !== null);
  const [week, setWeek] = useState(() => weekDraft(person.hours ?? businessHours));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const typed = phone.trim() ? staffPhone(phone) : null;
  const nameError = tried && !name.trim() ? t.people.issues.name : null;
  const phoneError = tried && phone.trim() && !typed ? t.people.issues.phone : null;
  const address = email.trim() ? staffEmail(email) : null;
  const emailError = taken ? t.people.issues.taken : tried && email.trim() && !address ? t.people.issues.email : null;
  const hours = own ? draftHours(week) : null;
  const patch = {
    ...(name.trim() !== person.name ? { name: name.trim() } : {}),
    ...(title.trim() !== (person.title ?? '') ? { title: title.trim() || null } : {}),
    ...(typed !== person.phone ? { phone: typed } : {}),
    ...(address !== person.email ? { email: address } : {}),
    ...(startedOn !== person.startedOn ? { startedOn } : {}),
    ...(own !== (person.hours !== null) || (own && !sameHours(hours, person.hours)) ? { hours } : {}),
  };
  const dirty = Object.keys(patch).length > 0;

  const save = async () => {
    setTried(true);
    setError(null);
    if (!name.trim() || (phone.trim() && !typed) || (email.trim() && !address) || (own && !hours)) return;
    if (!dirty) return onClose();
    setBusy(true);
    try {
      const { staff } = await attendanceRequest<{ staff: PanelStaff }>(restaurantId, `staff/${person.id}`, { method: 'PATCH', body: patch });
      onSaved(staff);
      onClose();
    } catch (err) {
      if (err instanceof AttendanceRequestError && err.code === 'EMAIL_TAKEN') setTaken(true);
      else setError(attendanceErrorText(err, locale));
      setBusy(false);
    }
  };

  // What is being saved cannot be called off any more.
  const close = () => {
    if (!busy) onClose();
  };

  return (
    <Modal
      title={person.name}
      onClose={close}
      size={560}
      closeGuard={() => dirty && !busy}
      closeConfirm={t.leave}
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
              {t.save}
            </BusyButton>
          </div>
        </div>
      }
    >
      {/* What is typed while it saves would be lost with the dialog. */}
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        <Field label={t.people.name} error={nameError}>
          <input className="bz-input w-full" value={name} maxLength={ATTENDANCE_LIMITS.nameMax} autoComplete="off" autoCapitalize="words" onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label={t.people.titleOptional}>
          <input className="bz-input w-full" value={title} maxLength={ATTENDANCE_LIMITS.titleMax} autoComplete="off" onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t.people.phoneOptional} error={phoneError}>
            <input className="bz-input w-full" type="tel" inputMode="tel" value={phone} maxLength={24} autoComplete="off" onChange={(event) => setPhone(event.target.value)} />
          </Field>
          <Field label={t.people.emailOptional} error={emailError}>
            <input
              className="bz-input w-full"
              type="email"
              inputMode="email"
              value={email}
              maxLength={254}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              onChange={(event) => {
                setEmail(event.target.value);
                setTaken(false);
              }}
            />
          </Field>
        </div>
        <DayField locale={locale} label={t.firstDay} hint={t.firstDayHint} value={startedOn} onChange={setStartedOn} {...firstDayChoice(today, person)} today={today} />
        <div className="sm:rounded-[18px] sm:bg-pn-canvas sm:p-4">
          <APSwitch size="sm" checked={own} onChange={setOwn} label={t.ownHours} sublabel={t.ownHoursHint} className="min-h-[44px]" />
          {own && (
            <div className="mt-2 border-t border-pn-line pt-1">
              <HoursEditor locale={locale} value={week} onChange={setWeek} onGrey />
            </div>
          )}
        </div>
      </fieldset>
    </Modal>
  );
}
