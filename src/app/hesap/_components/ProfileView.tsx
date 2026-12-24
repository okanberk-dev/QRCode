'use client';

// The account behind the initials (CLAUDE.md §61): short rows, each opens a
// sheet with one job.
import { useCallback, useState, type FormEvent, type ReactNode } from 'react';
import { Check, ChevronLeft, Globe, KeyRound, LogOut, Mail, Megaphone, Trash2, UserRound } from 'lucide-react';
import { Button, CustomerPage, Field, Row } from '@/components/loyalty/customer/pieces';
import Sheet from '@/components/loyalty/customer/Sheet';
import type { CustomerDto } from '@/lib/customer-auth';
import { formatPhoneForDisplay } from '@/lib/loyalty';
import { ACCOUNT_COPY, accountError, accountLegalLinks, customerApi, errorCode, type AccountCopy, type AccountLocale } from '../account-copy';
import { forgetPhoneCards } from '../phone-cards';
import { AccountFoot } from './chrome';
import { BirthdayInput, PasswordInput, readBirthday } from './fields';
import { ResendVerify } from './ResendVerify';

type Job = 'personal' | 'email' | 'password' | 'offers' | 'language' | 'logout' | 'delete';

interface FormProps {
  locale: AccountLocale;
  account: CustomerDto;
  /** Saved: the new account, what to say, and the sheet closes. */
  onDone: (account: CustomerDto, said: string) => void;
}

export default function ProfileView({ locale, account: initial }: { locale: AccountLocale; account: CustomerDto }) {
  const c = ACCOUNT_COPY[locale];
  const [account, setAccount] = useState(initial);
  const [job, setJob] = useState<Job | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const close = useCallback(() => setJob(null), []);
  const start = (next: Job) => () => {
    setSaid(null);
    setJob(next);
  };
  const props: FormProps = {
    locale,
    account,
    onDone: (next, words) => {
      setAccount(next);
      setSaid(words);
      setJob(null);
    },
  };
  const since = new Date(account.createdAt).toLocaleDateString(locale === 'tr' ? 'tr-TR' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' });

  const sheets: [Job, string, ReactNode][] = [
    ['personal', c.personal, <PersonalForm key="personal" {...props} />],
    ['email', c.email, <EmailForm key="email" {...props} />],
    ['password', account.hasPassword ? c.changePassword : c.setPassword, <PasswordForm key="password" {...props} />],
    ['offers', c.offers, <OffersForm key="offers" {...props} />],
    ['language', c.language, <LanguageForm key="language" {...props} />],
    ['logout', c.logout, <LogoutForm key="logout" c={c} />],
    ['delete', c.deleteTitle, <DeleteForm key="delete" locale={locale} hasPassword={account.hasPassword} />],
  ];

  return (
    <>
      <CustomerPage
        start={
          <a href={`/hesap${locale === account.locale ? '' : `?lang=${locale}`}`} className="-ml-1 inline-flex min-h-[44px] items-center gap-2.5 text-[17px] font-semibold tracking-[-0.02em]">
            <span className="cp-round">
              <ChevronLeft size={20} aria-hidden="true" />
            </span>
            {c.myCards}
          </a>
        }
      >
        <header className="px-1 pb-6 pt-3">
          <h1 className="cp-title">
            {account.firstName} {account.lastName}
          </h1>
          <p className="cp-quiet mt-1.5">{c.memberSince(since)}</p>
        </header>
        <div className="grid gap-3">
          {said && (
            <p className="cp-alert" data-tone="good" role="status">
              {said}
            </p>
          )}
          <div className="cp-rows">
            <Row icon={UserRound} label={c.personal} value={account.phone ? formatPhoneForDisplay(account.phone) : undefined} onClick={start('personal')} />
            <Row icon={Mail} label={c.email} value={account.emailVerified ? account.email : `${c.emailUnverified}: ${account.email}`} onClick={start('email')} />
            <Row icon={KeyRound} label={c.password} value={account.hasPassword ? c.passwordSet : c.passwordGoogle} onClick={start('password')} />
          </div>
          <div className="cp-rows">
            <Row icon={Megaphone} label={c.offers} value={account.marketingConsent ? c.offersOn : c.offersOff} onClick={start('offers')} />
            <Row icon={Globe} label={c.language} value={locale === 'tr' ? 'Türkçe' : 'English'} onClick={start('language')} />
          </div>
          <div className="cp-rows">
            <Row icon={LogOut} label={c.logout} onClick={start('logout')} />
            <Row icon={Trash2} label={c.deleteTitle} onClick={start('delete')} danger />
          </div>
          <AccountFoot locale={locale} query={null} />
        </div>
      </CustomerPage>
      {sheets.map(([id, title, body]) => (
        <Sheet key={id} open={job === id} onClose={close} title={title} locale={locale}>
          {body}
        </Sheet>
      ))}
    </>
  );
}

/** One request of a sheet: busy while it runs, its error in words. */
function useSend(c: AccountCopy) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async <T,>(job: () => Promise<T>, then: (value: T) => void) => {
    setBusy(true);
    setError(null);
    try {
      then(await job());
    } catch (err) {
      setError(accountError(c, errorCode(err)));
      setBusy(false);
    }
  };
  return { busy, error, send };
}

const patch = (body: Record<string, unknown>) =>
  customerApi<{ account: CustomerDto }>('/api/customer/me', { method: 'PATCH', body }).then(({ data }) => data.account);

function ErrorNote({ text }: { text: string | null }) {
  return text ? (
    <p className="cp-alert" role="alert">
      {text}
    </p>
  ) : null;
}

function PersonalForm({ locale, account, onDone }: FormProps) {
  const c = ACCOUNT_COPY[locale];
  const { busy, error, send } = useSend(c);
  const [firstName, setFirstName] = useState(account.firstName);
  const [lastName, setLastName] = useState(account.lastName);
  const [phone, setPhone] = useState(account.phone ? formatPhoneForDisplay(account.phone) : '');
  const [birthday, setBirthday] = useState({ day: String(account.birthDay ?? ''), month: String(account.birthMonth ?? '') });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(
      () => patch({ firstName, lastName, phone: phone.trim() || null, ...(readBirthday(birthday) ?? { birthMonth: null, birthDay: null }) }),
      (next) => onDone(next, c.saved),
    );
  };
  return (
    <form onSubmit={submit} className="grid gap-5">
      <p className="cp-quiet">{c.personalLead}</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label={c.firstName} value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" autoCapitalize="words" maxLength={40} required />
        <Field label={c.lastName} value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" autoCapitalize="words" maxLength={40} required />
      </div>
      <Field label={c.phone} value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" placeholder="05xx xxx xx xx" />
      <Field label={c.birthday} id="birthday" hint={c.birthdayHint}>
        <BirthdayInput c={c} field="cp-input" id="birthday" value={birthday} onChange={setBirthday} />
      </Field>
      <ErrorNote text={error} />
      <Button type="submit" big busy={busy}>
        {c.save}
      </Button>
    </form>
  );
}

function EmailForm({ locale, account, onDone }: FormProps) {
  const c = ACCOUNT_COPY[locale];
  const { busy, error, send } = useSend(c);
  const [email, setEmail] = useState(account.email);
  const [password, setPassword] = useState('');
  const changing = email.trim().toLowerCase() !== account.email;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(
      () => patch({ email: email.trim(), ...(account.hasPassword ? { currentPassword: password } : {}) }),
      (next) => onDone(next, c.verifySent),
    );
  };
  return (
    <form onSubmit={submit} className="grid gap-5">
      {!account.emailVerified && (
        <div className="grid justify-items-start gap-3">
          <p className="cp-quiet">
            {c.verifyTitle}. {c.verifyLead}
          </p>
          <ResendVerify locale={locale} />
        </div>
      )}
      <Field label={c.email} hint={c.emailLead} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" autoCapitalize="off" spellCheck={false} required />
      {changing && account.hasPassword && (
        <Field label={c.currentPassword} id="email-password" hint={c.emailChangeNeedsPassword}>
          <PasswordInput c={c} field="cp-input" id="email-password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </Field>
      )}
      <ErrorNote text={error} />
      <Button type="submit" big busy={busy} disabled={!changing}>
        {c.save}
      </Button>
    </form>
  );
}

function PasswordForm({ locale, account, onDone }: FormProps) {
  const c = ACCOUNT_COPY[locale];
  const { busy, error, send } = useSend(c);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(
      () => customerApi('/api/customer/me/password', { body: { ...(account.hasPassword ? { currentPassword: current } : {}), newPassword: next } }),
      () => onDone({ ...account, hasPassword: true }, c.passwordChanged),
    );
  };
  return (
    <form onSubmit={submit} className="grid gap-5">
      {account.hasPassword ? (
        <Field label={c.currentPassword} id="current-password">
          <PasswordInput c={c} field="cp-input" id="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
        </Field>
      ) : (
        <p className="cp-quiet">{c.passwordGoogleLead}</p>
      )}
      <Field label={c.newPassword} id="new-password" hint={c.passwordHint}>
        <PasswordInput c={c} field="cp-input" id="new-password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" minLength={8} />
      </Field>
      <ErrorNote text={error} />
      <Button type="submit" big busy={busy}>
        {c.save}
      </Button>
    </form>
  );
}

function OffersForm({ locale, account, onDone }: FormProps) {
  const c = ACCOUNT_COPY[locale];
  const { busy, error, send } = useSend(c);
  const allowed = account.marketingConsent;
  return (
    <div className="grid gap-5">
      <div>
        <p className="cp-quiet">{c.offersLead}</p>
        <a href={accountLegalLinks(locale).commercial} target="_blank" rel="noopener" className="cp-link">
          {c.commercial}
        </a>
      </div>
      <ErrorNote text={error} />
      <Button big kind={allowed ? 'quiet' : undefined} busy={busy} onClick={() => void send(() => patch({ marketingConsent: !allowed }), (next) => onDone(next, c.saved))}>
        {allowed ? c.offersStop : c.offersAllow}
      </Button>
    </div>
  );
}

function LanguageForm({ locale, account }: FormProps) {
  const c = ACCOUNT_COPY[locale];
  const { busy, error, send } = useSend(c);
  // The whole document changes its language, so the page opens again.
  const choose = (next: AccountLocale) =>
    void send(
      async () => {
        if (next !== account.locale) await patch({ locale: next });
      },
      () => window.location.assign('/hesap/profil'),
    );
  return (
    <div className="grid gap-2.5">
      {(['tr', 'en'] as const).map((option) => (
        <Button key={option} lang={option} kind="quiet" big disabled={busy} aria-pressed={option === locale} onClick={() => choose(option)}>
          {option === 'tr' ? 'Türkçe' : 'English'}
          {option === locale && <Check size={19} aria-hidden="true" />}
        </Button>
      ))}
      <ErrorNote text={error} />
    </div>
  );
}

function LogoutForm({ c }: { c: AccountCopy }) {
  const { busy, error, send } = useSend(c);
  const leave = (all: boolean) =>
    void send(
      () => customerApi<{ cards: string[] }>('/api/customer/auth/logout', { body: { all } }),
      ({ data }) => {
        forgetPhoneCards(data.cards);
        window.location.assign('/hesap');
      },
    );
  return (
    <div className="grid gap-2.5">
      <p className="cp-quiet mb-2">{c.logoutLead}</p>
      <ErrorNote text={error} />
      <Button big busy={busy} onClick={() => leave(false)}>
        {c.logout}
      </Button>
      <Button big kind="quiet" disabled={busy} onClick={() => leave(true)}>
        {c.logoutAll}
      </Button>
    </div>
  );
}

function DeleteForm({ locale, hasPassword }: { locale: AccountLocale; hasPassword: boolean }) {
  const c = ACCOUNT_COPY[locale];
  const { busy, error, send } = useSend(c);
  const [deleteCards, setDeleteCards] = useState(false);
  const [password, setPassword] = useState('');
  const [word, setWord] = useState('');
  const expected = locale === 'tr' ? 'SİL' : 'DELETE';
  const sure = hasPassword ? password.length > 0 : word.trim().toLocaleUpperCase(locale) === expected;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(
      () => customerApi('/api/customer/me', { method: 'DELETE', body: { deleteCards, confirm: 'DELETE', ...(hasPassword ? { currentPassword: password } : {}) } }),
      () => window.location.assign(`/hesap?deleted=1${locale === 'en' ? '&lang=en' : ''}`),
    );
  };
  return (
    <form onSubmit={submit} className="grid gap-5">
      <div>
        <p className="cp-quiet">
          {c.deleteLead} {!deleteCards && c.deleteKeep}
        </p>
        <label className="cp-check mt-2">
          <input type="checkbox" checked={deleteCards} onChange={(e) => setDeleteCards(e.target.checked)} />
          {c.deleteCardsToo}
        </label>
      </div>
      {hasPassword ? (
        <Field label={c.currentPassword} id="delete-password">
          <PasswordInput c={c} field="cp-input" id="delete-password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </Field>
      ) : (
        <Field label={c.deleteConfirmLabel} value={word} onChange={(e) => setWord(e.target.value)} autoCapitalize="characters" autoComplete="off" />
      )}
      <ErrorNote text={error} />
      <Button type="submit" big kind="danger" busy={busy} disabled={!sure}>
        {c.deleteButton}
      </Button>
    </form>
  );
}
