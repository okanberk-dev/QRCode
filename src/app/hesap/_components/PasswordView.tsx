'use client';

// Forgot password / set a new password from the link (CLAUDE.md §61).
import { useState } from 'react';
import Link from 'next/link';
import { Button, Field } from '@/components/loyalty/customer/pieces';
import { ACCOUNT_COPY, accountError, customerApi, errorCode, type AccountLocale } from '../account-copy';
import { PasswordInput } from './fields';

export default function PasswordView({ locale, token }: { locale: AccountLocale; token: string | null }) {
  const c = ACCOUNT_COPY[locale];
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (token) {
        await customerApi('/api/customer/auth/reset', { body: { token, password: value } });
        window.setTimeout(() => window.location.assign('/hesap'), 1200);
      } else {
        await customerApi('/api/customer/auth/forgot', { body: { email: value } });
      }
      setDone(true);
    } catch (err) {
      setError(accountError(c, errorCode(err)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <h1 className="cp-title">{token ? c.resetTitle : c.forgotTitle}</h1>
      {!token && <p className="cp-quiet mt-3 !text-[17px]">{c.forgotLead}</p>}
      {done ? (
        <p role="status" className="cp-alert mt-7" data-tone="good">
          {token ? c.resetDone : c.forgotSent}
        </p>
      ) : (
        <form onSubmit={submit} className="mt-7 grid gap-5">
          {token ? (
            <Field label={c.newPassword} hint={c.passwordHint} error={error} id="pw-new">
              <PasswordInput c={c} field="cp-input" id="pw-new" value={value} onChange={(e) => setValue(e.target.value)} autoComplete="new-password" minLength={8} />
            </Field>
          ) : (
            <Field label={c.email} error={error} type="email" value={value} onChange={(e) => setValue(e.target.value)} autoComplete="email" inputMode="email" autoCapitalize="off" spellCheck={false} required />
          )}
          <Button type="submit" big busy={busy}>
            {token ? c.resetSave : c.forgotSend}
          </Button>
        </form>
      )}
      <Link href={`/hesap/giris${locale === 'en' ? '?lang=en' : ''}`} className="cp-link mt-4">
        {c.toLoginLink}
      </Link>
    </section>
  );
}
