'use client';

import { useId, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { send } from '@/app/mesai/_lib/send';
import { staffCopy, staffError } from '../_lib/copy';
import PasswordField from './PasswordField';

export default function LoginForm({ locale, slug }: { locale: 'tr' | 'en'; slug: string | null }) {
  const t = staffCopy(locale);
  const id = useId();
  const [who, setWho] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!who.trim() || !password) return setError(who.trim() ? t.errors.NO_MATCH : t.errors.BAD_WHO);
    setBusy(true);
    setError(null);
    const res = await send('/personel/api/login', { who, password, slug });
    if (res.ok) return window.location.assign('/personel');
    setBusy(false);
    setError(staffError(t, res.code, res.data));
  }

  return (
    <form method="post" onSubmit={submit} className="grid gap-4" noValidate>
      <div>
        <label htmlFor={id} className="mb-1.5 block text-[14px] font-medium">
          {slug ? t.login.whoAt : t.login.who}
        </label>
        <input
          id={id}
          type="text"
          className="sp-field"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          inputMode="email"
          enterKeyHint="next"
          maxLength={254}
          value={who}
          onChange={(event) => setWho(event.target.value)}
        />
      </div>
      <PasswordField label={t.login.password} value={password} onChange={setPassword} words={t.me} />
      {error && (
        <p className="ms-alert" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="ms-button !min-h-[60px] !text-[18px]" data-kind="plain" disabled={busy}>
        {busy ? t.login.busy : t.login.submit}
      </button>
      <Link href="/personel/sifre" className="ms-link justify-self-center">
        {t.login.forgot}
      </Link>
    </form>
  );
}
