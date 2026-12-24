'use client';

import { useId, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { send } from '@/app/mesai/_lib/send';
import { staffCopy, staffError } from '../_lib/copy';

export default function ForgotForm({ locale }: { locale: 'tr' | 'en' }) {
  const t = staffCopy(locale);
  const id = useId();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await send('/personel/api/forgot', { email, lang: locale });
    setBusy(false);
    if (!res.ok) return setError(staffError(t, res.code, res.data));
    setSentTo(email.trim());
  }

  if (sentTo) {
    return (
      <div className="sp-card" role="status">
        <h2 className="text-[18px]">{t.forgot.sent}</h2>
        <p className="sp-quiet mt-1.5 break-words">{t.forgot.sentLead(sentTo)}</p>
        <Link href="/personel/giris" className="ms-link mt-2">
          {t.forgot.back}
        </Link>
      </div>
    );
  }
  return (
    <form method="post" onSubmit={submit} className="grid gap-4" noValidate>
      <div>
        <label htmlFor={id} className="mb-1.5 block text-[14px] font-medium">
          {t.forgot.email}
        </label>
        <input id={id} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="send" maxLength={254} className="sp-field" value={email} onChange={(event) => setEmail(event.target.value)} />
      </div>
      {error && (
        <p className="ms-alert" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="ms-button !min-h-[60px] !text-[18px]" data-kind="plain" disabled={busy}>
        {busy ? t.sending : t.forgot.submit}
      </button>
      <Link href="/personel/giris" className="ms-link justify-self-center">
        {t.forgot.back}
      </Link>
    </form>
  );
}
