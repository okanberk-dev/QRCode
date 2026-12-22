'use client';

// Forgot password / set a new password from the link (CLAUDE.md §61).
import { useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { ACCOUNT_COPY, accountError, customerApi, errorCode, type AccountLocale } from '../account-copy';
import { ErrorLine, Labeled } from './AuthView';
import { AuthTitle, BUTTON_DARK, FIELD, NOTE, TEXT_LINK } from '@/components/auth/auth-ui';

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
        setDone(true);
        window.setTimeout(() => window.location.assign('/hesap'), 1200);
      } else {
        await customerApi('/api/customer/auth/forgot', { body: { email: value } });
        setDone(true);
      }
    } catch (err) {
      setError(accountError(c, errorCode(err)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <AuthTitle title={token ? c.resetTitle : c.forgotTitle} lead={token ? undefined : c.forgotLead} />
      {done ? (
        <p role="status" className={`mt-8 ${NOTE}`}>
          {token ? c.resetDone : c.forgotSent}
        </p>
      ) : (
        <form onSubmit={submit} className="mt-8 space-y-5">
          {token ? (
            <Labeled label={c.newPassword} id="pw-new" hint={c.passwordHint}>
              <input id="pw-new" type="password" value={value} onChange={(e) => setValue(e.target.value)} className={FIELD} autoComplete="new-password" minLength={8} required />
            </Labeled>
          ) : (
            <Labeled label={c.email} id="pw-email">
              <input id="pw-email" type="email" value={value} onChange={(e) => setValue(e.target.value)} className={FIELD} autoComplete="email" inputMode="email" autoCapitalize="off" spellCheck={false} required />
            </Labeled>
          )}
          {error && <ErrorLine text={error} />}
          <button type="submit" className={BUTTON_DARK} disabled={busy}>
            {busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
            {token ? c.resetSave : c.forgotSend}
          </button>
        </form>
      )}
      <p className="mt-6 text-[16px]">
        <Link href="/hesap" className={TEXT_LINK}>
          {c.back}
        </Link>
      </p>
    </section>
  );
}
