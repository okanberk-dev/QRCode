'use client';

import { useCallback, useId, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronRight, LogOut } from 'lucide-react';
import { send } from '@/app/mesai/_lib/send';
import { formatPhoneForDisplay } from '@/lib/loyalty';
import { staffCopy, staffError, type StaffCopy } from '../_lib/copy';
import PasswordField from './PasswordField';
import Sheet from './Sheet';

interface Person {
  name: string;
  title: string | null;
  code: string;
  email: string | null;
  phone: string | null;
  /** `given`: the one the business chose. */
  password: 'none' | 'given' | 'own';
}

interface Props {
  locale: 'tr' | 'en';
  person: Person;
  business: { name: string; slug: string };
  /** How many businesses this phone is signed in to. */
  workplaces: number;
  phones: { id: string; label: string | null; here: boolean; seen: string }[];
  openPassword: boolean;
}

export default function AccountView({ locale, person, business, workplaces, phones, openPassword }: Props) {
  const t = staffCopy(locale);
  const router = useRouter();
  const [sheet, setSheet] = useState<'email' | 'password' | 'leave' | null>(openPassword ? 'password' : null);
  const [error, setError] = useState<string | null>(null);
  const close = useCallback(() => setSheet(null), []);
  const passwordWord = { none: t.me.noPassword, given: t.me.givenPassword, own: t.me.hasPassword }[person.password];

  async function run(path: string, body: unknown): Promise<boolean> {
    setError(null);
    const res = await send(`/personel/api/${path}`, body);
    if (!res.ok) setError(staffError(t, res.code, res.data));
    return res.ok;
  }

  async function language(lang: 'tr' | 'en') {
    // The whole document changes its language, its title and its manifest.
    if (lang !== locale && (await run('language', { lang }))) window.location.reload();
  }

  return (
    <>
      <div className="px-1 pb-4 pt-2">
        <h1 className="sp-title">{person.name}</h1>
        <p className="sp-quiet mt-1.5">{person.title ? `${person.title}, ${business.name}` : business.name}</p>
      </div>
      {error && (
        <p className="ms-alert mb-3" role="alert">
          {error}
        </p>
      )}

      <div className="sp-columns">
        <div className="grid gap-3">
          <section className="sp-card">
            <h2 className="sp-label">{t.me.number}</h2>
            <p className="mt-2 font-[family-name:var(--font-jetbrains-mono)] text-[46px] font-semibold leading-none tracking-[0.12em]">{person.code}</p>
            <p className="sp-quiet mt-3">{t.me.numberLead}</p>
          </section>

          <section className="sp-card !pb-2">
            <h2 className="sp-label">{t.me.signIn}</h2>
            <div className="sp-list mt-1">
              <SettingRow label={t.me.email} value={person.email ?? t.me.noEmail} onOpen={() => setSheet('email')} />
              <SettingRow label={t.me.password} value={passwordWord} onOpen={() => setSheet('password')} />
              {person.phone && <SettingRow label={t.me.phone} value={formatPhoneForDisplay(person.phone)} note={t.me.phoneLead} />}
            </div>
          </section>

          <section className="sp-card !pb-2">
            <h2 className="sp-label">{t.me.phones}</h2>
            <ul className="sp-list mt-1">
              {phones.map((phone) => (
                <li key={phone.id} className="sp-row">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-medium">{phone.label ?? t.me.unknownPhone}</span>
                    <span className="block text-[14px] text-[var(--ms-muted)]">{phone.here ? t.me.thisPhone : t.me.lastSeen(phone.seen)}</span>
                  </span>
                  {!phone.here && (
                    <button
                      type="button"
                      className="sp-pill"
                      onClick={async () => {
                        if (await run('phones', { id: phone.id })) router.refresh();
                      }}
                    >
                      {t.me.signOutPhone}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="mt-3 grid gap-3 min-[900px]:mt-0">
          <section className="sp-card">
            <h2 className="sp-label">{t.me.seesTitle}</h2>
            <ul className="mt-2 grid gap-1.5 text-[15px] leading-[1.45]">
              {t.me.sees.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="sp-quiet mt-3">{t.me.seesNot}</p>
            <a className="ms-link mt-1" href={`/mesai/${business.slug}/aydinlatma${locale === 'en' ? '?lang=en' : ''}`}>
              {t.me.notice}
            </a>
          </section>

          <section className="sp-card">
            <h2 className="sp-label mb-2.5">{t.me.language}</h2>
            <div className="sp-switch" role="group" aria-label={t.me.language}>
              <button type="button" lang="tr" aria-pressed={locale === 'tr'} onClick={() => language('tr')}>
                Türkçe
              </button>
              <button type="button" lang="en" aria-pressed={locale === 'en'} onClick={() => language('en')}>
                English
              </button>
            </div>
          </section>

          <button type="button" className="sp-card sp-row !py-3 text-[16px] font-medium" onClick={() => setSheet('leave')}>
            <LogOut size={19} aria-hidden="true" />
            {t.me.signOut}
          </button>
        </div>
      </div>

      {sheet === 'email' && (
        <Sheet title={person.email ? t.me.changeEmail : t.me.addEmail} closeLabel={t.close} onClose={close}>
          <EmailForm t={t} person={person} onDone={close} />
        </Sheet>
      )}
      {sheet === 'password' && (
        <Sheet title={person.password === 'none' ? t.me.setPassword : t.me.changePassword} closeLabel={t.close} onClose={close}>
          <PasswordForm t={t} person={person} onDone={close} />
        </Sheet>
      )}
      {sheet === 'leave' && (
        <Sheet title={t.me.signOut} closeLabel={t.close} onClose={close}>
          <p className="sp-quiet !text-[16px]">{t.me.signOutLead}</p>
          <div className="grid gap-2.5">
            {(workplaces > 1 ? [false, true] : [true]).map((all) => (
              <button
                key={String(all)}
                type="button"
                className="ms-button !min-h-[56px] !text-[17px]"
                data-kind={all && workplaces > 1 ? 'quiet' : 'plain'}
                onClick={async () => {
                  if (await run('signout', { all })) window.location.assign(all ? '/personel/giris' : '/personel');
                }}
              >
                {all && workplaces > 1 ? t.me.signOutAll : t.me.signOut}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </>
  );
}

function SettingRow({ label, value, note, onOpen }: { label: string; value: string; note?: string; onOpen?: () => void }): ReactNode {
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] text-[var(--ms-muted)]">{label}</span>
        <span className="block truncate text-[16px] font-medium">{value}</span>
        {note && <span className="block text-[13px] text-[var(--ms-muted)]">{note}</span>}
      </span>
      {onOpen && <ChevronRight size={18} className="text-[var(--ms-muted)]" aria-hidden="true" />}
    </>
  );
  return onOpen ? (
    <button type="button" className="sp-row" onClick={onOpen}>
      {body}
    </button>
  ) : (
    <div className="sp-row">{body}</div>
  );
}

function FormEnd({ t, error, busy }: { t: StaffCopy; error: string | null; busy: boolean }) {
  return (
    <>
      {error && (
        <p className="ms-alert" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="ms-button !min-h-[56px] !text-[17px]" data-kind="plain" disabled={busy}>
        {busy ? t.saving : t.me.save}
      </button>
    </>
  );
}

function useSave(t: StaffCopy, onDone: () => void) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (path: string, body: unknown) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await send(`/personel/api/${path}`, body);
    setBusy(false);
    if (!res.ok) return setError(staffError(t, res.code, res.data));
    router.refresh();
    onDone();
  };
  return { busy, error, save };
}

function EmailForm({ t, person, onDone }: { t: StaffCopy; person: Person; onDone: () => void }) {
  const id = useId();
  const [email, setEmail] = useState(person.email ?? '');
  const [password, setPassword] = useState('');
  const { busy, error, save } = useSave(t, onDone);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save('email', { email: email.trim() || null, password: password || null });
  };
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <p className="sp-quiet">{t.me.emailLead}</p>
      <div>
        <label htmlFor={id} className="mb-1.5 block text-[14px] font-medium">
          {t.me.email}
        </label>
        <input id={id} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={254} className="sp-field" value={email} onChange={(event) => setEmail(event.target.value)} />
      </div>
      {person.password !== 'none' && <PasswordField label={t.me.current} value={password} onChange={setPassword} words={t.me} />}
      <FormEnd t={t} error={error} busy={busy} />
      {person.email && (
        <button type="button" className="ms-link justify-self-center" onClick={() => save('email', { email: null, password: password || null })}>
          {t.me.remove}
        </button>
      )}
    </form>
  );
}

function PasswordForm({ t, person, onDone }: { t: StaffCopy; person: Person; onDone: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const { busy, error, save } = useSave(t, onDone);
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save('password', { current: current || null, next });
      }}
    >
      <p className="sp-quiet">{person.password === 'given' ? t.me.givenLead : t.me.passwordLead}</p>
      {person.password !== 'none' && <PasswordField label={person.password === 'given' ? t.me.givenPassword : t.me.current} value={current} onChange={setCurrent} words={t.me} />}
      <PasswordField label={t.me.next} hint={t.me.passwordHint} value={next} onChange={setNext} words={t.me} fresh />
      <FormEnd t={t} error={error} busy={busy} />
    </form>
  );
}
