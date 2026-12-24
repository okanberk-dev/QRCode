'use client';

// Opens a card at the counter for a customer who has none (§60). A name or a
// phone is enough; the customer has to have seen the privacy notice.
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Field, Modal } from '@/components/ui';
import { normalizePhone } from '@/lib/loyalty';
import { LoyaltyApiError, loyaltyFetch, loyaltyMessage, type MemberDto } from './loyalty-client';

export interface EnrolStart {
  firstName: string;
  lastName: string;
  phone: string;
}

/** What was typed in the search field already says who it is. */
export function enrolStart(query: string): EnrolStart {
  const typed = query.trim();
  if (typed.replace(/\D/g, '').length >= 7) return { firstName: '', lastName: '', phone: typed };
  const parts = typed.split(/\s+/).filter(Boolean);
  if (parts.length < 2) return { firstName: parts[0] ?? '', lastName: '', phone: '' };
  return { firstName: parts.slice(0, -1).join(' '), lastName: parts[parts.length - 1], phone: '' };
}

type Problem = 'name' | 'phone' | 'birthday' | 'notice';

export default function EnrolDialog({
  locale,
  restaurantId,
  start,
  asksBirthday,
  onCreated,
  onExists,
  onClose,
}: {
  locale: 'tr' | 'en';
  restaurantId: string;
  start: EnrolStart;
  /** The card has a birthday gift. */
  asksBirthday: boolean;
  onCreated: (member: MemberDto) => void;
  /** This phone already has a card. */
  onExists: (phone: string) => void;
  onClose: () => void;
}) {
  const tr = locale === 'tr';
  const [form, setForm] = useState({ ...start, email: '', birthDay: '', birthMonth: '', marketing: false, notice: false });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof form>) => {
    setError(null);
    setForm((f) => ({ ...f, ...patch }));
  };

  const phone = form.phone.trim();
  const day = Number.parseInt(form.birthDay, 10);
  const month = Number.parseInt(form.birthMonth, 10);
  const birthdayTyped = Boolean(form.birthDay || form.birthMonth);
  const birthdayGood = day >= 1 && day <= 31 && month >= 1 && month <= 12;
  const problems: Partial<Record<Problem, string>> = {
    ...(!phone && !form.firstName.trim() && !form.lastName.trim()
      ? { name: tr ? 'Adını ya da telefonunu yazın.' : 'Enter the name or the phone.' }
      : {}),
    ...(phone && !normalizePhone(phone) ? { phone: tr ? 'Numarayı 05xx ile başlayarak yazın.' : 'Check the number.' } : {}),
    ...(birthdayTyped && !birthdayGood ? { birthday: tr ? 'Gün ve ayı yazın, örneğin 14 ve 6.' : 'Enter the day and the month, for example 14 and 6.' } : {}),
    ...(!form.notice ? { notice: tr ? 'Kart açmak için müşterinin onayı gerekir.' : 'The customer has to agree before a card is opened.' } : {}),
  };
  const said = (key: Problem) => (tried ? problems[key] ?? null : null);

  const submit = async () => {
    setTried(true);
    const first = (['name', 'phone', 'birthday', 'notice'] as const).find((key) => problems[key]);
    if (first) {
      document.getElementById({ name: 'enrol-first', phone: 'enrol-phone', birthday: 'enrol-day', notice: 'enrol-notice' }[first])?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await loyaltyFetch<{ member: MemberDto }>(`/api/restaurants/${restaurantId}/loyalty/members`, {
        method: 'POST',
        body: JSON.stringify({
          firstName: form.firstName.trim() || null,
          lastName: form.lastName.trim() || null,
          phone: phone || null,
          email: form.email.trim() || null,
          ...(birthdayTyped ? { birthMonth: month, birthDay: day } : {}),
          marketingConsent: form.marketing,
          noticeConfirmed: true,
        }),
      });
      onCreated(r.member);
    } catch (err) {
      if (err instanceof LoyaltyApiError && err.code === 'PHONE_EXISTS') {
        onExists(phone);
        return;
      }
      setError(loyaltyMessage(err, locale));
      setBusy(false);
    }
  };

  const digits = (value: string) => value.replace(/\D/g, '').slice(0, 2);

  return (
    <Modal
      title={tr ? 'Yeni üye' : 'New member'}
      onClose={onClose}
      size={480}
      closeGuard={() => form.firstName !== start.firstName || form.lastName !== start.lastName || form.phone !== start.phone || Boolean(form.email)}
      closeConfirm={
        tr
          ? undefined
          : { title: 'Close without opening a card?', body: 'What you typed will not be kept.', confirm: 'Close', cancel: 'Go on' }
      }
      footer={
        <>
          <button type="button" className="bz-btn" onClick={onClose}>
            {tr ? 'Vazgeç' : 'Cancel'}
          </button>
          <button type="button" className="bz-btn-primary" disabled={busy} aria-busy={busy || undefined} onClick={() => void submit()}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {tr ? 'Kartı aç' : 'Open the card'}
          </button>
        </>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={tr ? 'Ad' : 'First name'} htmlFor="enrol-first">
              <input id="enrol-first" value={form.firstName} onChange={(e) => set({ firstName: e.target.value })} className="bz-input w-full" autoCapitalize="words" autoComplete="off" enterKeyHint="next" aria-invalid={said('name') ? true : undefined} />
            </Field>
            <Field label={tr ? 'Soyad' : 'Last name'} htmlFor="enrol-last">
              <input id="enrol-last" value={form.lastName} onChange={(e) => set({ lastName: e.target.value })} className="bz-input w-full" autoCapitalize="words" autoComplete="off" enterKeyHint="next" />
            </Field>
          </div>
          {said('name') && (
            <p role="alert" className="mt-2 text-[13px] text-pn-negative">
              {said('name')}
            </p>
          )}
        </div>
        <Field label={tr ? 'Telefon (isteğe bağlı)' : 'Phone (optional)'} htmlFor="enrol-phone" error={said('phone')}>
          <input id="enrol-phone" value={form.phone} onChange={(e) => set({ phone: e.target.value })} className="bz-input w-full" type="tel" inputMode="tel" autoComplete="off" placeholder="0532 123 45 67" enterKeyHint="next" />
        </Field>
        <Field label={tr ? 'E-posta (isteğe bağlı)' : 'E-mail (optional)'} htmlFor="enrol-email">
          <input id="enrol-email" type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} className="bz-input w-full" inputMode="email" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
        </Field>
        {asksBirthday && (
          <div role="group" aria-labelledby="enrol-birthday">
            <p id="enrol-birthday" className="mb-2 text-[14px] font-medium text-pn-ink">
              {tr ? 'Doğum günü (isteğe bağlı)' : 'Birthday (optional)'}
            </p>
            <div className="flex gap-2">
              <input id="enrol-day" value={form.birthDay} onChange={(e) => set({ birthDay: digits(e.target.value) })} className="bz-input w-24" inputMode="numeric" placeholder={tr ? 'Gün' : 'Day'} aria-label={tr ? 'Gün' : 'Day'} />
              <input value={form.birthMonth} onChange={(e) => set({ birthMonth: digits(e.target.value) })} className="bz-input w-24" inputMode="numeric" placeholder={tr ? 'Ay' : 'Month'} aria-label={tr ? 'Ay' : 'Month'} />
            </div>
            {said('birthday') && (
              <p role="alert" className="mt-2 text-[13px] text-pn-negative">
                {said('birthday')}
              </p>
            )}
          </div>
        )}
        <div className="border-t border-pn-line pt-3">
          <Consent id="enrol-notice" checked={form.notice} onChange={(notice) => set({ notice })}>
            {tr ? 'Müşteri, bilgilerinin sadakat kartı için kullanılacağını öğrendi ve kabul etti.' : 'The customer was told their details are used for the loyalty card and agreed.'}
          </Consent>
          {said('notice') && (
            <p role="alert" className="pb-2 pl-[30px] text-[13px] text-pn-negative">
              {said('notice')}
            </p>
          )}
          <Consent id="enrol-marketing" checked={form.marketing} onChange={(marketing) => set({ marketing })}>
            {tr ? 'Kampanya mesajı almayı da kabul etti (isteğe bağlı).' : 'They also agreed to messages about offers (optional).'}
          </Consent>
        </div>
        {error && (
          <p role="alert" className="text-[13px] leading-[1.45] text-pn-negative">
            {error}
          </p>
        )}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
}

function Consent({ id, checked, onChange, children }: { id: string; checked: boolean; onChange: (next: boolean) => void; children: string }) {
  return (
    <label className="flex min-h-[44px] cursor-pointer items-start gap-3 py-2.5 text-[14px] leading-[1.45] text-pn-ink">
      <input id={id} type="checkbox" className="mt-px h-[18px] w-[18px] shrink-0 accent-pn-ink" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}
