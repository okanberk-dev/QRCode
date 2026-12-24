'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { send } from '@/app/mesai/_lib/send';
import { staffCopy, staffError } from '../_lib/copy';
import PasswordField from './PasswordField';

/** One tap opens the panel; a password is a choice, only a reset asks for one. */
export default function JoinForm({ locale, token, reset }: { locale: 'tr' | 'en'; token: string; reset: boolean }) {
  const t = staffCopy(locale);
  const [withPassword, setWithPassword] = useState(reset);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The secret leaves the address bar and the history.
  useEffect(() => window.history.replaceState(window.history.state, '', window.location.pathname), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await send('/personel/api/join', { token, password: withPassword ? password : null });
    if (res.ok) return window.location.assign('/personel');
    setBusy(false);
    setError(staffError(t, res.code, res.data));
  }

  return (
    // A tap before this script is there: the browser posts the form itself.
    <form action="/personel/api/join" method="post" onSubmit={submit} className="grid gap-4">
      <input type="hidden" name="token" value={token} />
      {withPassword && <PasswordField name="password" label={t.me.next} hint={t.me.passwordHint} value={password} onChange={setPassword} words={t.me} fresh autoFocus={!reset} />}
      {error && (
        <p className="ms-alert" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="ms-button" data-kind={reset ? 'plain' : 'in'} disabled={busy}>
        {busy ? t.join.busy : reset ? t.join.resetGo : t.join.go}
      </button>
      {!withPassword && (
        <button type="button" className="ms-link justify-self-center" onClick={() => setWithPassword(true)}>
          {t.join.withPassword}
        </button>
      )}
    </form>
  );
}
