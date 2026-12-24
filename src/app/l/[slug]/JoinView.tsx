'use client';

// The way into a loyalty program (CLAUDE.md §60, §61), on the first screen of
// the business's page:
// - Signed-in Buaze customer → one tap, the card lands in "Kartlarım".
// - "Google ile katıl" → the Google window, then the account is opened (or
//   signed in) and the card is created in the same tap. A Google name
//   without a last name asks for it once.
// - "Google olmadan katıl" → first + last name only; phone, e-mail and
//   birthday fold away as optional (2026-11-28).
// Google: acceptance is the line under the button. The other two: one box
// for the terms and the privacy notice. Marketing is an opt-in for the
// business only (§19.1). The join tap also unlocks the card page's sound.
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { Button, Field } from '@/components/loyalty/customer/pieces';
import GoogleJoinButton from '@/components/loyalty/GoogleJoinButton';
import { haptic, unlockAudio } from '@/lib/loyalty-sound';
import { CARD_STORAGE_PREFIX, JOIN_COPY, type PublicLocale } from '../loyalty-public';

interface Props {
  locale: PublicLocale;
  slug: string;
  source: 'qr' | 'nfc' | 'link';
  account: { firstName: string; lastName: string; phone: string | null; email: string; hasBirthday: boolean } | null;
  /** A second person on this phone: straight to the name form, the phone's own card is not offered. */
  someoneElse: boolean;
  /** The programme gives a birthday gift, so the birthday is worth asking for. */
  asksBirthday: boolean;
}

/** Survives the Google redirect fallback (popup blocked): what was ticked. */
const INTENT_KEY = (slug: string) => `buaze:loyalty-google:${slug}`;

type JoinResponse = { status?: string; cardPath?: string | null; emailSent?: boolean; code?: string } | null;

export default function JoinView({ locale, slug, source, account, someoneElse, asksBirthday }: Props) {
  const t = JOIN_COPY[locale];
  const tr = locale === 'tr';
  const router = useRouter();
  const [saved, setSaved] = useState<string | null>(null);
  const [step, setStep] = useState<'choose' | 'guest' | 'account'>(someoneElse ? 'guest' : account ? 'account' : 'choose');
  const [more, setMore] = useState(false);
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    day: '',
    month: '',
    consent: false,
    marketing: false,
    website: '',
  });
  const [busy, setBusy] = useState<null | 'google' | 'join'>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** The customer pressed the button with something missing. */
  const [checked, setChecked] = useState(false);
  // Google said yes but the name has no last name: ask once, then retry.
  const [googleName, setGoogleName] = useState<{ idToken: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const attempt = useRef(0);

  useEffect(() => {
    document.documentElement.lang = locale;
    if (someoneElse) return;
    try {
      setSaved(window.localStorage.getItem(`${CARD_STORAGE_PREFIX}${slug}`));
    } catch {
      /* storage blocked: the page offers a new card */
    }
  }, [locale, slug, someoneElse]);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));

  const birthday = () => {
    const month = Number.parseInt(form.month, 10);
    const day = Number.parseInt(form.day, 10);
    return Number.isFinite(month) && Number.isFinite(day) ? { birthMonth: month, birthDay: day } : {};
  };

  const openCard = useCallback(
    (data: JoinResponse) => {
      if (!data?.cardPath) return false;
      try {
        window.localStorage.setItem(`${CARD_STORAGE_PREFIX}${slug}`, data.cardPath);
      } catch {
        /* storage blocked */
      }
      const qs = [locale === 'en' ? 'lang=en' : null, data.status === 'created' ? 'new=1' : null].filter(Boolean).join('&');
      router.push(`${data.cardPath}${qs ? `?${qs}` : ''}`);
      return true;
    },
    [locale, router, slug],
  );

  /** Creates the card; `useAccount` uses the signed-in profile. */
  const postJoin = useCallback(
    async (useAccount: boolean, marketing: boolean, extra: Record<string, unknown>) => {
      const res = await fetch(`/api/public/loyalty/${slug}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...extra, useAccount, consent: true, marketingConsent: marketing, locale, source }),
      });
      const data = (await res.json().catch(() => null)) as JoinResponse;
      if (res.ok && (data?.status === 'created' || data?.status === 'own') && openCard(data)) return true;
      if (res.ok && data?.status === 'exists') {
        setNotice(data.emailSent ? t.existsMailed : t.exists);
        return false;
      }
      setError(t.errors[data?.code ?? ''] ?? t.errors.DEFAULT);
      return false;
    },
    [locale, openCard, slug, source, t],
  );

  /**
   * Google → Buaze customer account (opened with the account terms the
   * customer just accepted, or simply signed in) → card. Business marketing
   * consent is not the account's: the account starts without it.
   */
  const finishGoogle = useCallback(
    async (idToken: string, marketing: boolean, names?: { firstName: string; lastName: string }) => {
      setBusy('google');
      setError(null);
      try {
        const res = await fetch('/api/customer/auth/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            idToken,
            locale,
            consentTerms: true,
            consentPrivacy: true,
            marketingConsent: false,
            ...(names ?? {}),
          }),
        });
        const data = (await res.json().catch(() => null)) as { code?: string } | null;
        if (!res.ok) {
          if (data?.code === 'NAME_REQUIRED') {
            setGoogleName({ idToken });
            setBusy(null);
            return;
          }
          setGoogleName(null);
          setError(t.errors[data?.code ?? ''] ?? t.errors.DEFAULT);
          setBusy(null);
          return;
        }
        setGoogleName(null);
        if (!(await postJoin(true, marketing, {}))) setBusy(null);
      } catch {
        setError(t.errors.DEFAULT);
        setBusy(null);
      }
    },
    [locale, postJoin, t],
  );

  // Google redirect fallback (popup blocked): finish on return.
  useEffect(() => {
    if (account) return;
    let cancelled = false;
    void (async () => {
      try {
        const mod = await import('@/lib/firebase-client');
        mod.preloadGoogleSignIn();
        if (!mod.isGoogleRedirectPending()) return;
        let intent: { marketing?: boolean } | null = null;
        try {
          intent = JSON.parse(window.sessionStorage.getItem(INTENT_KEY(slug)) ?? 'null');
          window.sessionStorage.removeItem(INTENT_KEY(slug));
        } catch {
          intent = null;
        }
        setBusy('google');
        const idToken = await mod.consumeGoogleRedirectIdToken();
        if (cancelled) return;
        if (!idToken || !intent) {
          setBusy(null);
          return;
        }
        setForm((f) => ({ ...f, consent: true, marketing: Boolean(intent?.marketing) }));
        await finishGoogle(idToken, Boolean(intent.marketing));
      } catch {
        if (!cancelled) setBusy(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [account, finishGoogle, slug]);

  const nameMissing = !form.firstName.trim() || !form.lastName.trim();

  /** Shows what is missing and goes to it; true when nothing is. */
  const complete = (missing: boolean) => {
    setChecked(missing);
    if (missing) window.setTimeout(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
    return !missing;
  };

  // Classic Google button (2026-11-28, kullanıcı kararı): one tap opens
  // Google straight away, like signing up on the site. Acceptance is the
  // "Devam ederek … kabul etmiş olursunuz" line under the button; only the
  // optional marketing opt-in stays a checkbox (never pre-checked).
  const joinWithGoogle = async () => {
    // Inside the tap: lets the card page play its sound after the redirect.
    unlockAudio();
    haptic(10);
    setError(null);
    setNotice(null);
    setBusy('google');
    const mine = ++attempt.current;
    let settled = false;
    let stop = () => {};
    try {
      window.sessionStorage.setItem(INTENT_KEY(slug), JSON.stringify({ marketing: form.marketing }));
    } catch {
      /* storage blocked: the popup path still works */
    }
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
        setError(t.googleUnavailable);
        setBusy(null);
        return;
      }
      if (result.status === 'idToken') {
        try {
          window.sessionStorage.removeItem(INTENT_KEY(slug));
        } catch {
          /* ignore */
        }
        await finishGoogle(result.idToken, form.marketing);
      }
    } catch (err) {
      settled = true;
      stop();
      if (attempt.current !== mine) return;
      setBusy(null);
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      if (code.startsWith('auth/')) {
        const { getFirebaseErrorMessage } = await import('@/lib/firebase-client');
        setError(getFirebaseErrorMessage(err, locale));
        return;
      }
      setError(t.errors.DEFAULT);
    }
  };

  const join = async (event: FormEvent, useAccount: boolean) => {
    event.preventDefault();
    if (!complete(!form.consent || (!useAccount && nameMissing))) return;
    unlockAudio();
    haptic(10);
    setBusy('join');
    setError(null);
    setNotice(null);
    const phone = form.phone.trim() || null;
    try {
      const ok = await postJoin(
        useAccount,
        form.marketing,
        useAccount
          ? { phone, ...birthday() }
          : {
              firstName: form.firstName.trim(),
              lastName: form.lastName.trim(),
              phone,
              email: form.email.trim() || null,
              ...birthday(),
              ...(form.website ? { website: form.website } : {}),
            },
      );
      if (!ok) setBusy(null);
    } catch {
      setError(t.errors.DEFAULT);
      setBusy(null);
    }
  };

  const legalQ = tr ? '' : '?lang=en';
  const doc = (href: string, text: string) => (
    <a href={href} target="_blank" rel="noopener" className="underline underline-offset-[3px]">
      {text}
    </a>
  );
  const terms = `/l/${slug}/kosullar${legalQ}`;
  const privacy = `/l/${slug}/aydinlatma${legalQ}`;

  const messages = (error || notice) && (
    <p className="cp-alert" data-tone={error ? undefined : 'good'} role={error ? 'alert' : 'status'}>
      {error ?? notice}
    </p>
  );

  const marketingBox = (
    <label className="cp-check">
      <input type="checkbox" checked={form.marketing} onChange={(e) => set('marketing', e.target.checked)} />
      <span>{t.marketing}</span>
    </label>
  );

  const consentBoxes = (
    <div>
      <label className="cp-check">
        <input
          type="checkbox"
          checked={form.consent}
          onChange={(e) => set('consent', e.target.checked)}
          aria-invalid={(checked && !form.consent) || undefined}
          aria-describedby={checked && !form.consent ? 'join-consent-error' : undefined}
        />
        <span>
          {tr ? (
            <>
              {doc(terms, 'Üyelik koşullarını')} kabul ediyorum, {doc(privacy, 'aydınlatma metnini')} okudum
            </>
          ) : (
            <>
              I accept the {doc(terms, 'membership terms')} and have read the {doc(privacy, 'privacy notice')}
            </>
          )}
        </span>
      </label>
      {checked && !form.consent && (
        <p id="join-consent-error" role="alert" className="pb-1 pl-[34px] text-[14px] text-[color:var(--cp-red)]">
          {t.consentMissing}
        </p>
      )}
      {marketingBox}
    </div>
  );

  const nameFields = (
    <div className="grid grid-cols-2 items-start gap-2.5">
      <Field
        label={t.firstName}
        error={checked && !form.firstName.trim() ? t.firstNameMissing : null}
        value={form.firstName}
        maxLength={40}
        onChange={(e) => set('firstName', e.target.value)}
        autoComplete="given-name"
        autoCapitalize="words"
        enterKeyHint="next"
      />
      <Field
        label={t.lastName}
        error={checked && !form.lastName.trim() ? t.lastNameMissing : null}
        value={form.lastName}
        maxLength={40}
        onChange={(e) => set('lastName', e.target.value)}
        autoComplete="family-name"
        autoCapitalize="words"
        enterKeyHint="done"
      />
    </div>
  );

  const optional = (label: string, fields: ReactNode) => (
    <div>
      <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left text-[15px] font-medium">
        {label}
        <ChevronDown size={18} aria-hidden="true" className={`shrink-0 transition-transform motion-reduce:transition-none ${more ? 'rotate-180' : ''}`} />
      </button>
      {more && <div className="grid gap-5 pt-2">{fields}</div>}
    </div>
  );

  const phoneField = (
    <Field label={t.phone} hint={t.phoneHint} type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} inputMode="tel" autoComplete="tel" placeholder="05xx xxx xx xx" />
  );

  const birthdayField = asksBirthday && (
    <fieldset>
      <legend className="mb-2 text-[15px] font-semibold tracking-[-0.01em]">{t.birthday}</legend>
      <div className="flex gap-2.5">
        <Select value={form.day} onChange={(value) => set('day', value)} label={t.day} options={Array.from({ length: 31 }, (_, i) => String(i + 1))} className="w-28 shrink-0" />
        <Select
          value={form.month}
          onChange={(value) => set('month', value)}
          label={t.month}
          options={Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2024, i, 1)).toLocaleDateString(tr ? 'tr-TR' : 'en-GB', { month: 'long', timeZone: 'UTC' }))}
          className="min-w-0 flex-1"
        />
      </div>
    </fieldset>
  );

  const go = (next: typeof step) => {
    setStep(next);
    setError(null);
    setNotice(null);
    setChecked(false);
  };

  if (googleName) {
    return (
      <form
        ref={formRef}
        noValidate
        className="cp-card grid grid-cols-1 gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (complete(nameMissing)) void finishGoogle(googleName.idToken, form.marketing, { firstName: form.firstName.trim(), lastName: form.lastName.trim() });
        }}
      >
        <div>
          <h2 className="text-[20px]">{t.googleNameTitle}</h2>
          <p className="cp-quiet mt-1">{t.googleNameLead}</p>
        </div>
        {nameFields}
        {messages}
        <Button type="submit" big busy={busy !== null}>
          {t.continue}
        </Button>
      </form>
    );
  }

  if (account && step === 'account') {
    return (
      <form ref={formRef} noValidate className="grid grid-cols-1 gap-3" onSubmit={(e) => void join(e, true)}>
        <div className="cp-card !px-5 !py-3">
          {consentBoxes}
          {(!account.phone || (asksBirthday && !account.hasBirthday)) &&
            optional(
              t.optionalAccount,
              <>
                {!account.phone && phoneField}
                {!account.hasBirthday && birthdayField}
              </>,
            )}
        </div>
        {messages}
        <Button type="submit" big busy={busy !== null}>
          {t.accountJoin(account.firstName)}
        </Button>
        <p className="cp-quiet px-4 text-center !text-[14px]">{t.accountShares}</p>
        <button type="button" className="cp-link mx-auto" onClick={() => go('guest')}>
          {t.guestInstead}
        </button>
      </form>
    );
  }

  if (step === 'guest') {
    return (
      <form ref={formRef} noValidate className="cp-card grid grid-cols-1 gap-4" onSubmit={(e) => void join(e, false)}>
        {nameFields}
        {optional(
          t.optional,
          <>
            {phoneField}
            <Field
              label={t.email}
              hint={t.emailHint}
              type="email"
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
              inputMode="email"
              autoComplete="email"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
            {birthdayField}
          </>,
        )}
        {/* Honeypot: hidden from people, tempting for bots. */}
        <input
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={form.website}
          onChange={(e) => set('website', e.target.value)}
          className="absolute -left-[9999px] h-0 w-0 opacity-0"
          aria-hidden="true"
        />
        {consentBoxes}
        {messages}
        <Button type="submit" big busy={busy !== null}>
          {t.submit}
        </Button>
        <button type="button" className="cp-link mx-auto" onClick={() => go(account ? 'account' : 'choose')}>
          {account ? t.accountInstead : t.googleJoin}
        </button>
      </form>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      {saved && (
        <a href={saved} className="cp-button !justify-between" data-size="big">
          <span className="text-[16px]">{t.savedCard}</span>
          <span className="underline underline-offset-4">{t.submit}</span>
        </a>
      )}
      {messages}
      <GoogleJoinButton label={busy === 'google' ? t.googleBusy : t.googleJoin} busy={busy === 'google'} onClick={() => void joinWithGoogle()} />
      <p className="px-2 text-center text-[13px] leading-[1.45] text-[color:var(--cp-muted)]">
        {tr ? (
          <>
            Devam ederek {doc(terms, 'üyelik')} ve {doc('/tr/musteri-hesabi-kosullari', 'Buaze hesap koşullarını')} kabul etmiş, {doc(privacy, 'işletmenin')} ve{' '}
            {doc('/tr/musteri-hesabi-aydinlatma', 'Buaze’nin aydınlatma metinlerini')} okumuş olursunuz.
          </>
        ) : (
          <>
            By continuing you accept the {doc(terms, 'membership')} and {doc('/en/musteri-hesabi-kosullari', 'Buaze account terms')} and confirm you have read the privacy notices of{' '}
            {doc(privacy, 'the business')} and {doc('/en/musteri-hesabi-aydinlatma', 'Buaze')}.
          </>
        )}
      </p>
      <div className="flex justify-center text-[color:var(--cp-muted)]">{marketingBox}</div>
      <Button kind="canvas" big disabled={busy !== null} onClick={() => go('guest')}>
        {t.withoutGoogle}
      </Button>
      <a className="cp-link mx-auto" href={`/hesap/giris?${tr ? '' : 'lang=en&'}next=${encodeURIComponent(`/l/${slug}${source === 'nfc' ? '?source=nfc' : ''}`)}`}>
        {t.emailSignIn}
      </a>
    </div>
  );
}

function Select({ value, onChange, label, options, className }: { value: string; onChange: (value: string) => void; label: string; options: string[]; className: string }) {
  return (
    <span className={`relative block ${className}`}>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className="cp-input cursor-pointer appearance-none !pr-10">
        <option value="">{label}</option>
        {options.map((option, i) => (
          <option key={option} value={i + 1}>
            {option}
          </option>
        ))}
      </select>
      {/* iOS draws no arrow once `appearance` is off. */}
      <ChevronDown size={18} aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2" />
    </span>
  );
}
