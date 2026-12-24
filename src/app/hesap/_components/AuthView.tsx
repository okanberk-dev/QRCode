'use client';

// Sign in / sign up for the Buaze customer account (CLAUDE.md §61): Google
// first, e-mail + password below. A new Google user sees one consent step
// (name check, terms + privacy notice, opt-in marketing). Phone and birthday
// are never asked for: they fold away as optional (2026-11-28). Also the
// "Müşteri" tab of /auth/login, so the look is auth-ui's.
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, Loader2 } from 'lucide-react';
import { ACCOUNT_COPY, accountError, accountLegalLinks, customerApi, errorCode, type AccountLocale } from '../account-copy';
import { BirthdayInput, PasswordInput, readBirthday } from './fields';
import { BUTTON_DARK, BUTTON_LINE, CHECKBOX, FIELD, GoogleIcon, LABEL, NOTE, OrDivider, TEXT_LINK } from '@/components/auth/auth-ui';

type Mode = 'login' | 'register';

interface GoogleProfile {
  email: string;
  firstName: string;
  lastName: string;
}

export default function AuthView({
  locale,
  mode: initialMode,
  next,
  intro,
  embedded = false,
  folded = false,
}: {
  locale: AccountLocale;
  mode: Mode;
  next: string;
  /** Why they are here, under the title: "Kafe Lale kartınız hesabınızda saklanacak". */
  intro?: string | null;
  /**
   * Inside a page that has its own title: the "Müşteri" tab of the business
   * sign-in page, the offer under the cards of a phone.
   */
  embedded?: boolean;
  /** Only the two ways in; the e-mail form opens with its button. */
  folded?: boolean;
}) {
  const c = ACCOUNT_COPY[locale];
  const legal = accountLegalLinks(locale);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [busy, setBusy] = useState<null | 'form' | 'google'>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
    birthday: { day: '', month: '' },
    consent: false,
    marketing: false,
    website: '',
  });
  const [google, setGoogle] = useState<{ idToken: string; profile: GoogleProfile } | null>(null);
  const [more, setMore] = useState(false);
  const [withEmail, setWithEmail] = useState(!folded);
  const attempt = useRef(0);

  const done = useCallback(() => {
    window.location.assign(next);
  }, [next]);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((s) => ({ ...s, [key]: value }));

  const sendGoogle = useCallback(
    async (idToken: string, extra?: Record<string, unknown>) => {
      const { status, data } = await customerApi<{ code?: string; profile?: GoogleProfile }>('/api/customer/auth/google', {
        body: { idToken, locale, ...extra },
      });
      if (status === 409 && data.code === 'SIGNUP_REQUIRED' && data.profile) {
        setGoogle({ idToken, profile: data.profile });
        setForm((s) => ({ ...s, firstName: data.profile!.firstName, lastName: data.profile!.lastName, email: data.profile!.email }));
        setBusy(null);
        return;
      }
      done();
    },
    [done, locale],
  );

  // Google redirect fallback: finish the sign-in on return.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const mod = await import('@/lib/firebase-client');
        mod.preloadGoogleSignIn();
        if (!mod.isGoogleRedirectPending()) return;
        setBusy('google');
        const idToken = await mod.consumeGoogleRedirectIdToken();
        if (cancelled) return;
        if (!idToken) {
          setBusy(null);
          return;
        }
        await sendGoogle(idToken);
      } catch (err) {
        if (cancelled) return;
        setBusy(null);
        setError(accountError(c, errorCode(err)));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [c, sendGoogle]);

  const startGoogle = async () => {
    setError(null);
    setNotice(null);
    setBusy('google');
    const mine = ++attempt.current;
    let settled = false;
    let stop = () => {};
    try {
      const mod = await import('@/lib/firebase-client');
      stop = mod.watchPopupFocusReturn(() => {
        if (!settled && attempt.current === mine) setBusy(null);
      });
      const result = await mod.startGoogleSignIn();
      settled = true;
      stop();
      if (attempt.current !== mine) return;
      if (result.status === 'unconfigured') {
        setNotice(c.googleUnavailable);
        setBusy(null);
        return;
      }
      if (result.status === 'idToken') await sendGoogle(result.idToken);
    } catch (err) {
      settled = true;
      stop();
      if (attempt.current !== mine) return;
      const code = (err as { code?: string })?.code ?? '';
      setBusy(null);
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      if (code.startsWith('auth/')) {
        const { getFirebaseErrorMessage } = await import('@/lib/firebase-client');
        setError(getFirebaseErrorMessage(err, locale));
        return;
      }
      setError(accountError(c, errorCode(err)));
    }
  };

  const finishGoogleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!google) return;
    if (!form.consent) {
      setError(c.errors.CONSENT_REQUIRED);
      return;
    }
    setError(null);
    setBusy('form');
    try {
      await sendGoogle(google.idToken, {
        consentTerms: true,
        consentPrivacy: true,
        marketingConsent: form.marketing,
        firstName: form.firstName,
        lastName: form.lastName,
        phone: form.phone.trim() || null,
        ...readBirthday(form.birthday),
      });
    } catch (err) {
      const code = errorCode(err);
      // The Google token lives one hour; start over if it expired.
      if (code === 'GOOGLE_TOKEN_INVALID') setGoogle(null);
      setError(accountError(c, code));
      setBusy(null);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (mode === 'register' && !form.consent) {
      setError(c.errors.CONSENT_REQUIRED);
      return;
    }
    setBusy('form');
    try {
      if (mode === 'login') {
        await customerApi('/api/customer/auth/login', { body: { email: form.email, password: form.password } });
      } else {
        await customerApi('/api/customer/auth/register', {
          body: {
            firstName: form.firstName,
            lastName: form.lastName,
            email: form.email,
            phone: form.phone.trim() || null,
            password: form.password,
            ...readBirthday(form.birthday),
            consentTerms: true,
            consentPrivacy: true,
            marketingConsent: form.marketing,
            locale,
            website: form.website || undefined,
          },
        });
      }
      done();
    } catch (err) {
      setError(accountError(c, errorCode(err)));
      setBusy(null);
    }
  };

  const consentLink = 'font-medium text-[#0A0A0A] underline underline-offset-2';
  const consentBlock = (
    <div className="space-y-3.5 border-t border-[#E4E4E0] pt-5 text-[15px] leading-[1.55] text-[#525252]">
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" className={CHECKBOX} checked={form.consent} onChange={(e) => set('consent', e.target.checked)} required />
        <span>
          {c.consent[0]}
          <a href={legal.terms} target="_blank" rel="noopener" className={consentLink}>
            {c.consent[1]}
          </a>
          {c.consent[2]}
          <a href={legal.privacy} target="_blank" rel="noopener" className={consentLink}>
            {c.consent[3]}
          </a>
          {c.consent[4]}
        </span>
      </label>
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" className={CHECKBOX} checked={form.marketing} onChange={(e) => set('marketing', e.target.checked)} />
        <span>
          {c.marketing}{' '}
          <a href={legal.commercial} target="_blank" rel="noopener" className={consentLink}>
            {c.commercial}
          </a>
        </span>
      </label>
    </div>
  );

  const nameFields = (
    <div className="grid grid-cols-2 gap-3">
      <Labeled label={c.firstName} id="acc-first">
        <input id="acc-first" value={form.firstName} onChange={(e) => set('firstName', e.target.value)} className={FIELD} autoComplete="given-name" autoCapitalize="words" enterKeyHint="next" required maxLength={40} />
      </Labeled>
      <Labeled label={c.lastName} id="acc-last">
        <input id="acc-last" value={form.lastName} onChange={(e) => set('lastName', e.target.value)} className={FIELD} autoComplete="family-name" autoCapitalize="words" enterKeyHint="next" required maxLength={40} />
      </Labeled>
    </div>
  );

  const extraFields = (
    <>
      <button
        type="button"
        onClick={() => setMore((v) => !v)}
        aria-expanded={more}
        className="flex min-h-[44px] w-full items-center justify-between rounded-sm text-left text-[15px] font-medium text-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2"
      >
        <span>{c.optionalMore}</span>
        <ChevronDown size={18} aria-hidden="true" className={`transition-transform motion-reduce:transition-none ${more ? 'rotate-180' : ''}`} />
      </button>
      {more && (
        <>
          <Labeled label={c.phone} id="acc-phone" hint={c.phoneHint}>
            <input id="acc-phone" value={form.phone} onChange={(e) => set('phone', e.target.value)} className={FIELD} inputMode="tel" autoComplete="tel" placeholder="05xx xxx xx xx" enterKeyHint="next" />
          </Labeled>
          <Labeled label={c.birthday} id="acc-bday" hint={c.birthdayHint}>
            <BirthdayInput c={c} field={FIELD} id="acc-bday" value={form.birthday} onChange={(value) => set('birthday', value)} />
          </Labeled>
        </>
      )}
    </>
  );

  if (google) {
    const Title = embedded ? 'h2' : 'h1';
    return (
      <section>
        <Title className="text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-[#0A0A0A]">{c.googleConsentTitle}</Title>
        <p className="mt-3 text-[16px] leading-[1.6] text-[#525252]">{c.googleConsentLead}</p>
        <form onSubmit={finishGoogleSignup} className="mt-7 space-y-5">
          <p className={`truncate ${NOTE}`}>{google.profile.email}</p>
          {nameFields}
          {extraFields}
          {consentBlock}
          {error && <ErrorLine text={error} />}
          <div className="flex gap-3">
            <button type="button" className={`${BUTTON_LINE} !w-auto`} onClick={() => { setGoogle(null); setError(null); }}>
              {c.back}
            </button>
            <button type="submit" className={`${BUTTON_DARK} min-w-0 flex-1`} disabled={busy !== null}>
              {busy === 'form' && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
              {c.googleContinue}
            </button>
          </div>
        </form>
      </section>
    );
  }

  const googleButton = (
    <>
      <button type="button" onClick={() => void startGoogle()} disabled={busy !== null} className={BUTTON_LINE}>
        {busy === 'google' ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <GoogleIcon />}
        {busy === 'google' ? c.googleBusy : c.google}
      </button>
      {notice && <p className="mt-3 rounded-[20px] bg-[#FFFAEB] px-4 py-3 text-[15px] text-[#92400E]">{notice}</p>}
    </>
  );

  if (!withEmail) {
    return (
      <section>
        {googleButton}
        <button type="button" className={`${BUTTON_LINE} mt-2.5 !border-transparent !bg-[#F1F1EF]`} onClick={() => setWithEmail(true)}>
          {c.withEmail}
        </button>
        {error && (
          <div className="mt-3">
            <ErrorLine text={error} />
          </div>
        )}
      </section>
    );
  }

  const title = mode === 'login' ? c.loginTitle : c.registerTitle;
  return (
    <section>
      {embedded ? (
        <h2 className="sr-only">{title}</h2>
      ) : (
        <header className="mb-7">
          <h1 className="cp-title">{title}</h1>
          <p className="mt-3 text-[17px] leading-[1.5] text-[#6B6B6B]">{intro ?? (mode === 'login' ? c.loginLead : c.registerLead)}</p>
        </header>
      )}

      {googleButton}

      <div className="my-6">
        <OrDivider locale={locale} />
      </div>

      <form onSubmit={submit} className="space-y-5" noValidate={false}>
        {mode === 'register' && nameFields}
        <Labeled label={c.email} id="acc-email">
          <input id="acc-email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} className={FIELD} autoComplete="email" inputMode="email" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="next" required />
        </Labeled>
        <Labeled label={c.password} id="acc-password" hint={mode === 'register' ? c.passwordHint : undefined}>
          <PasswordInput c={c} field={FIELD} id="acc-password" value={form.password} onChange={(e) => set('password', e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'register' ? 8 : undefined} enterKeyHint={mode === 'login' ? 'go' : 'next'} />
        </Labeled>
        {mode === 'register' && extraFields}
        {mode === 'register' && consentBlock}
        {/* Honeypot: hidden from people. */}
        <input type="text" name="website" value={form.website} onChange={(e) => set('website', e.target.value)} className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" />
        {error && <ErrorLine text={error} />}
        <button type="submit" className={BUTTON_DARK} disabled={busy !== null}>
          {busy === 'form' && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
          {busy === 'form' ? c.working : mode === 'login' ? c.login : c.register}
        </button>
      </form>

      <div className="mt-4 flex flex-col text-[16px] text-[#525252] sm:flex-row sm:items-center sm:justify-between">
        <span>
          {mode === 'login' ? c.toRegister : c.toLogin}{' '}
          <button
            type="button"
            className={`${TEXT_LINK} min-h-[44px]`}
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError(null);
            }}
          >
            {mode === 'login' ? c.toRegisterLink : c.toLoginLink}
          </button>
        </span>
        {mode === 'login' && (
          <Link href={`/hesap/sifre${locale === 'en' ? '?lang=en' : ''}`} className={`${TEXT_LINK} inline-flex min-h-[44px] items-center self-start`}>
            {c.forgot}
          </Link>
        )}
      </div>
    </section>
  );
}

function Labeled({
  label,
  id,
  hint,
  children,
}: {
  label: string;
  id: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      {children}
      {hint && <p className="mt-2 text-[14px] leading-[1.45] text-[#6B6B6B]">{hint}</p>}
    </div>
  );
}

function ErrorLine({ text }: { text: string }) {
  return (
    <p role="alert" className="rounded-[18px] bg-[#FDECEC] px-4 py-3 text-[15px] leading-[1.45] text-[#7C1810]">
      {text}
    </p>
  );
}
