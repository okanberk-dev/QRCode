'use client';

import { readNextParam, withNext } from '@/lib/safe-next';
import { signupTouchForRegister } from '@/lib/signup-source';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Loader2, Eye, EyeOff } from 'lucide-react';
import type { Locale } from '@/lib/translations';
import {
  getRecaptchaToken,
  preloadRecaptcha,
  prefetchRecaptchaToken,
  takeRecaptchaToken,
} from '@/lib/recaptcha-client';
import RecaptchaNotice from '@/components/RecaptchaNotice';
import { AlertBanner } from '@/components/ui';
import { BUTTON_DARK, BUTTON_LINE, CHECKBOX, FIELD, GoogleIcon, LABEL, NOTE, OrDivider, TEXT_LINK } from './auth-ui';

interface LoginFormProps {
  locale: Locale;
  t: {
    auth_email: string;
    auth_password: string;
    auth_login_btn: string;
    auth_login_loading: string;
    auth_no_account: string;
    auth_register_link: string;
    auth_forgot: string;
  };
  /** On the sign-in page: switches to the "Müşteri" tab instead of leaving for /hesap/giris. */
  onCustomerSignIn?: () => void;
}

export default function LoginForm({ locale, t, onCustomerSignIn }: LoginFormProps) {
  const searchParams = useSearchParams();
  const prefilledEmail = searchParams.get('email')?.trim() ?? '';
  // Deep link back after sign-in: `?next=` (panel pages, checkout) or the
  // older `?redirect=` (billing review page). Same-origin paths only.
  const nextPath = readNextParam(searchParams);
  const [loading, setLoading] = useState(false);
  // Google button feedback: 'popup' while the Google window is open,
  // 'finalizing' while our /api/auth/google round-trip runs.
  const [googleStage, setGoogleStage] = useState<'idle' | 'popup' | 'finalizing'>('idle');
  // A newer click supersedes an older pending popup (Firebase cancels it with
  // `auth/cancelled-popup-request`); only the latest attempt may touch the UI.
  const googleAttemptRef = useRef(0);
  const [error, setError] = useState('');
  // Set with an error that has a way forward (an ended trial → pricing).
  const [errorLink, setErrorLink] = useState<{ href: string; label: string } | null>(null);
  const [notice, setNotice] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  // `?email=` query param ile gelen kullanıcılarda (örn. davet linki sonrası
  // session expire, password reset sonrası) email otomatik doldurulur.
  // Kullanıcı yine değiştirebilir — sadece pre-fill, readonly değil.
  const [form, setForm] = useState({ email: prefilledEmail, password: '', rememberMe: false });

  // 2FA challenge state — login route twoFactorEnabled=true ise needs2FA döner.
  // challengeToken (5dk JWT) ve email hatırla, 6 haneli kod girişi göster.
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [challengeEmail, setChallengeEmail] = useState<string>('');
  const [twoFactorCode, setTwoFactorCode] = useState('');

  // Google said who it is but there is no business account for that e-mail:
  // a loyalty customer (§61) goes to their cards, a new business opens one.
  const [noBusiness, setNoBusiness] = useState<{ idToken: string; customerAccount: boolean } | null>(null);
  const [choiceBusy, setChoiceBusy] = useState<null | 'customer' | 'business'>(null);

  const finalizeGoogleSignIn = async (idToken: string, intent: 'login' | 'register' = 'login') => {
    setLoading(true);
    setGoogleStage('finalizing');
    // Token was prefetched the moment the Google popup opened (see
    // handleGoogleSignIn) — by now it is usually already resolved, so this
    // no longer adds a script-load + execute round-trip after the popup.
    const recaptchaToken = intent === 'login' ? await takeRecaptchaToken('auth_google') : await getRecaptchaToken('auth_google');
    let res: Response;
    let data: { error?: string; isNewUser?: boolean; onboardingCompleted?: boolean; code?: string; customerAccount?: boolean };
    try {
      res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken,
          recaptchaToken,
          locale,
          intent,
          // Only a new business account stores it (CLAUDE.md §31.6).
          ...(intent === 'register' ? { signupSource: signupTouchForRegister() } : {}),
        }),
      });
      data = await res.json();
    } catch {
      setError(locale === 'tr' ? 'Bağlantı hatası. Lütfen tekrar deneyin.' : 'Connection error. Please try again.');
      setLoading(false);
      setGoogleStage('idle');
      return;
    }
    if (res.status === 409 && data.code === 'NO_BUSINESS_ACCOUNT') {
      setNoBusiness({ idToken, customerAccount: Boolean(data.customerAccount) });
      setLoading(false);
      setGoogleStage('idle');
      return;
    }
    if (!res.ok) {
      setError(data.error || (locale === 'tr' ? 'Google ile giriş yapılamadı.' : 'Google sign-in failed.'));
      setLoading(false);
      setGoogleStage('idle');
      return;
    }
    const needsOnboarding = data.isNewUser || data.onboardingCompleted === false;
    // A deep link (e.g. a plan's checkout) wins; onboarding can follow later.
    const redirectPath = nextPath ?? (needsOnboarding ? `/${locale}/onboarding` : `/${locale}/dashboard`);
    window.location.href = redirectPath;
  };

  useEffect(() => {
    let cancelled = false;
    // Warm both third-party SDKs while the user is still reading the form so
    // the first click / submit doesn't pay their download + handshake cost.
    preloadRecaptcha();
    (async () => {
      try {
        const { consumeGoogleRedirectIdToken, isGoogleRedirectPending, preloadGoogleSignIn } =
          await import('@/lib/firebase-client');
        preloadGoogleSignIn();
        const wasGoogleRedirectPending = isGoogleRedirectPending();
        if (wasGoogleRedirectPending) setLoading(true);
        const idToken = await consumeGoogleRedirectIdToken();
        if (cancelled) return;
        if (!idToken) {
          if (wasGoogleRedirectPending) setLoading(false);
          return;
        }
        await finalizeGoogleSignIn(idToken);
      } catch (err) {
        console.error('[google-redirect-result]', err);
        const { getFirebaseErrorMessage } = await import('@/lib/firebase-client');
        setError(getFirebaseErrorMessage(err, locale));
        setLoading(false);
        setGoogleStage('idle');
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGoogleSignIn = async () => {
    const attempt = ++googleAttemptRef.current;
    const isCurrent = () => attempt === googleAttemptRef.current;
    setError('');
    setErrorLink(null);
    setNotice('');
    setLoading(true);
    setGoogleStage('popup');
    // Run the reCAPTCHA execute concurrently with the Google popup instead
    // of after it — the two are independent network round-trips.
    prefetchRecaptchaToken('auth_google');
    let settled = false;
    let stopWatching = () => {};
    try {
      const { startGoogleSignIn, watchPopupFocusReturn } = await import('@/lib/firebase-client');
      // Closing the Google window is only noticed by Firebase ~10 s later;
      // re-enable the button as soon as focus is back and nothing arrived.
      stopWatching = watchPopupFocusReturn(() => {
        if (settled || !isCurrent()) return;
        setLoading(false);
        setGoogleStage('idle');
      });
      const result = await startGoogleSignIn();
      settled = true;
      stopWatching();
      if (!isCurrent()) return;
      if (result.status === 'unconfigured') {
        setNotice(
          locale === 'tr'
            ? 'Google ile giriş henüz aktif değil. Lütfen e-posta ile devam edin.'
            : 'Google sign-in is not active yet. Please continue with email.'
        );
        setLoading(false);
        setGoogleStage('idle');
        return;
      }
      if (result.status === 'idToken') {
        await finalizeGoogleSignIn(result.idToken);
        return;
      }
      // status === 'redirecting' — browser navigates away; result handled by
      // the mount effect on return.
    } catch (err: unknown) {
      settled = true;
      stopWatching();
      if (!isCurrent()) return;
      setGoogleStage('idle');
      const code = (err as { code?: string })?.code;
      // User dismissed the popup — not an error, just reset UI.
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setLoading(false);
        return;
      }
      console.error('[google-signin]', err);
      const { getFirebaseErrorMessage } = await import('@/lib/firebase-client');
      setError(getFirebaseErrorMessage(err, locale));
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setErrorLink(null);
    setNotice('');
    setLoading(true);

    try {
      const recaptchaToken = await getRecaptchaToken('auth_login');
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, recaptchaToken, locale }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.trialExpired) {
          // Owners now sign in after the trial and are sent to pricing by the
          // panel; an old response still gets a way to the plans.
          setError(
            locale === 'tr'
              ? 'Ücretsiz deneme süreniz sona erdi. Devam etmek için bir paket seçebilirsiniz.'
              : 'Your free trial has ended. Choose a plan to continue.'
          );
          setErrorLink({
            href: `/${locale}/pricing?trial=expired`,
            label: locale === 'tr' ? 'Paketleri görün' : 'See the plans',
          });
          setLoading(false);
          return;
        }
        if (data.error === 'email_not_verified' && data.email) {
          // §22 — Davet akışında oluşan team_member hesabı, mail onayı henüz
          // gelmemiş. Kullanıcıyı check-email sayfasına yönlendir; orada
          // "Tekrar gönder" butonuyla yeni mail isteyebilir.
          window.location.href = `/${locale}/auth/check-email?email=${encodeURIComponent(String(data.email))}`;
          return;
        }
        setError(data.error || (locale === 'tr' ? 'Giriş yapılamadı.' : 'Login failed.'));
        setLoading(false);
        return;
      }

      // 2FA challenge — şifre doğru ama hesapta 2FA aktif. ChallengeToken sakla,
      // UI 6 haneli kod input'una geçer; cookie hâlâ set EDİLMEDİ.
      if (data.needs2FA && typeof data.challengeToken === 'string') {
        setChallengeToken(data.challengeToken);
        setChallengeEmail(data.email || form.email);
        setLoading(false);
        return;
      }

      window.location.href = nextPath ?? `/${locale}/dashboard`;
    } catch {
      setError(locale === 'tr' ? 'Bağlantı hatası.' : 'Connection error.');
      setLoading(false);
    }
  };

  const handle2FASubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeToken || loading) return;
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeToken, code: twoFactorCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || (locale === 'tr' ? 'Doğrulama başarısız.' : 'Verification failed.'));
        setLoading(false);
        return;
      }
      window.location.href = nextPath ?? `/${locale}/dashboard`;
    } catch {
      setError(locale === 'tr' ? 'Bağlantı hatası.' : 'Connection error.');
      setLoading(false);
    }
  };

  /** Sign in to the Buaze customer account with the same Google answer. */
  const continueAsCustomer = async () => {
    if (!noBusiness) return;
    setChoiceBusy('customer');
    setError('');
    try {
      const res = await fetch('/api/customer/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: noBusiness.idToken, locale }),
      });
      if (res.ok) {
        window.location.href = `/hesap${locale === 'en' ? '?lang=en' : ''}`;
        return;
      }
      // No customer account yet: the customer page asks for its consents.
      window.location.href = `/hesap/kayit${locale === 'en' ? '?lang=en' : ''}`;
    } catch {
      setError(locale === 'tr' ? 'Bağlantı hatası. Lütfen tekrar deneyin.' : 'Connection error. Please try again.');
      setChoiceBusy(null);
    }
  };

  const openBusinessAccount = async () => {
    if (!noBusiness) return;
    setChoiceBusy('business');
    setError('');
    const idToken = noBusiness.idToken;
    setNoBusiness(null);
    await finalizeGoogleSignIn(idToken, 'register');
    setChoiceBusy(null);
  };

  const cancelTwoFactor = () => {
    setChallengeToken(null);
    setTwoFactorCode('');
    setError('');
    setLoading(false);
  };

  // 2FA challenge state'inde Google + email/password formu gizle, sadece 6 haneli
  // kod prompt'u render et. Geri al butonu form state'i temizler.
  if (challengeToken) {
    return (
      <form onSubmit={handle2FASubmit} className="flex flex-col gap-4">
        {error && <AlertBanner kind="danger">{error}</AlertBanner>}
        <p className={NOTE}>
          {locale === 'tr'
            ? 'İki adımlı doğrulama açık. Kimlik doğrulama uygulamanızdaki 6 haneli kodu ya da bir yedek kodu girin.'
            : 'Two-step verification is on. Enter the 6-digit code from your authenticator app or a backup code.'}
          {challengeEmail ? <span className="mt-1 block text-[#0A0A0A]">{challengeEmail}</span> : null}
        </p>
        <div>
          <label htmlFor="login-2fa" className={LABEL}>
            {locale === 'tr' ? 'Doğrulama kodu' : 'Verification code'}
          </label>
          <input
            id="login-2fa"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            value={twoFactorCode}
            onChange={(e) => setTwoFactorCode(e.target.value.replace(/[^0-9A-Za-z-]/g, '').slice(0, 12))}
            className={`${FIELD} text-center text-[22px] font-medium tabular-nums tracking-[0.2em]`}
            maxLength={12}
            required
          />
        </div>
        <button type="submit" disabled={loading || twoFactorCode.length < 6} className={BUTTON_DARK}>
          {loading && <Loader2 size={18} className="animate-spin" aria-hidden />}
          {locale === 'tr' ? 'Doğrula ve giriş yap' : 'Verify and sign in'}
        </button>
        <button type="button" onClick={cancelTwoFactor} className={`${TEXT_LINK} min-h-[44px] self-center text-[15px]`}>
          {locale === 'tr' ? 'Şifre adımına dön' : 'Back to password'}
        </button>
        <RecaptchaNotice locale={locale} />
      </form>
    );
  }

  if (noBusiness) {
    const tr = locale === 'tr';
    const customerFirst = noBusiness.customerAccount;
    const customerBtn = (
      <button
        type="button"
        onClick={() => void continueAsCustomer()}
        disabled={choiceBusy !== null}
        className={customerFirst ? BUTTON_DARK : BUTTON_LINE}
      >
        {choiceBusy === 'customer' && <Loader2 size={16} className="animate-spin" aria-hidden />}
        {customerFirst ? (tr ? 'Sadakat kartlarıma git' : 'Go to my loyalty cards') : tr ? 'Müşteri olarak devam et' : 'Continue as a customer'}
      </button>
    );
    const businessBtn = (
      <button
        type="button"
        onClick={() => void openBusinessAccount()}
        disabled={choiceBusy !== null}
        className={customerFirst ? BUTTON_LINE : BUTTON_DARK}
      >
        {choiceBusy === 'business' && <Loader2 size={16} className="animate-spin" aria-hidden />}
        {tr ? 'İşletme hesabı aç (14 gün ücretsiz)' : 'Open a business account (14 days free)'}
      </button>
    );
    return (
      <div className="flex flex-col gap-4" role="region" aria-live="polite">
        {error && <AlertBanner kind="danger">{error}</AlertBanner>}
        <div className={NOTE}>
          <p className="text-[17px] font-semibold text-[#0A0A0A]">
            {customerFirst
              ? tr
                ? 'Bu Google hesabı bir müşteri hesabı'
                : 'This Google account is a customer account'
              : tr
                ? 'Bu Google hesabıyla bir işletme hesabı yok'
                : 'No business account for this Google account'}
          </p>
          <p className="mt-1">
            {customerFirst
              ? tr
                ? 'Bu hesapla Buaze sadakat kartlarınızı kullanıyorsunuz. Kartlarınıza gidebilir ya da işletmeniz için ayrı bir işletme hesabı açabilirsiniz.'
                : 'You use this account for your Buaze loyalty cards. Go to your cards, or open a separate business account for your business.'
              : tr
                ? 'Bir işletmeyi yönetecekseniz işletme hesabı açın. Bir işletmenin sadakat kartını kullanıyorsanız müşteri olarak devam edin.'
                : 'If you run a business, open a business account. If you use a business’s loyalty card, continue as a customer.'}
          </p>
        </div>
        {customerFirst ? (
          <>
            {customerBtn}
            {businessBtn}
          </>
        ) : (
          <>
            {businessBtn}
            {customerBtn}
          </>
        )}
        <button
          type="button"
          onClick={() => setNoBusiness(null)}
          disabled={choiceBusy !== null}
          className={`${TEXT_LINK} min-h-[44px] self-center text-[15px]`}
        >
          {tr ? 'Giriş ekranına dön' : 'Back to sign in'}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {error && (
        <AlertBanner kind="danger">
          {error}
          {errorLink && (
            <>
              {' '}
              <Link href={errorLink.href} className="font-semibold underline underline-offset-2">
                {errorLink.label}
              </Link>
            </>
          )}
        </AlertBanner>
      )}
      {notice && !error && <AlertBanner kind="lime">{notice}</AlertBanner>}

      <button type="button" onClick={handleGoogleSignIn} disabled={loading} className={BUTTON_LINE}>
        {googleStage === 'idle' ? <GoogleIcon /> : <Loader2 size={18} className="animate-spin text-[#737373]" aria-hidden />}
        <span aria-live="polite">
          {googleStage === 'popup'
            ? (locale === 'tr' ? 'Google penceresinde devam edin…' : 'Continue in the Google window…')
            : googleStage === 'finalizing'
              ? (locale === 'tr' ? 'Giriş yapılıyor…' : 'Signing you in…')
              : (locale === 'tr' ? 'Google ile devam et' : 'Continue with Google')}
        </span>
      </button>

      <OrDivider locale={locale} />

      <div>
        <label htmlFor="login-email" className={LABEL}>
          {t.auth_email}
        </label>
        <input
          id="login-email"
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          value={form.email}
          onChange={(e) => setForm(prev => ({ ...prev, email: e.target.value }))}
          className={FIELD}
          placeholder={locale === 'tr' ? 'ornek@isletmeniz.com' : 'you@yourbusiness.com'}
        />
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-4">
          <label htmlFor="login-password" className={LABEL}>
            {t.auth_password}
          </label>
          <Link href={`/${locale}/auth/forgot-password`} className={`${TEXT_LINK} text-[15px]`}>
            {locale === 'tr' ? 'Şifremi unuttum' : 'Forgot password?'}
          </Link>
        </div>
        <div className="relative">
          <input
            id="login-password"
            type={showPassword ? 'text' : 'password'}
            required
            autoComplete="current-password"
            enterKeyHint="send"
            // With a prefilled e-mail (`?email=`) the password is the only
            // thing left to type.
            autoFocus={!!prefilledEmail}
            value={form.password}
            onChange={(e) => setForm(prev => ({ ...prev, password: e.target.value }))}
            className={`${FIELD} pr-14`}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full text-[#6B6B6B] transition-colors hover:text-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]"
            aria-label={
              showPassword
                ? locale === 'tr' ? 'Şifreyi gizle' : 'Hide password'
                : locale === 'tr' ? 'Şifreyi göster' : 'Show password'
            }
          >
            {showPassword ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
          </button>
        </div>
      </div>

      <label htmlFor="rememberMe" className="flex min-h-[44px] cursor-pointer select-none items-center gap-3 text-[15px] text-[#525252]">
        <input
          type="checkbox"
          id="rememberMe"
          checked={form.rememberMe}
          onChange={(e) => setForm(prev => ({ ...prev, rememberMe: e.target.checked }))}
          className={CHECKBOX.replace('mt-0.5 ', '')}
        />
        {locale === 'tr' ? 'Beni hatırla' : 'Remember me'}
      </label>

      <button type="submit" id="login-submit-btn" disabled={loading} className={BUTTON_DARK}>
        {loading ? <Loader2 className="animate-spin" size={18} aria-hidden /> : null}
        {loading ? t.auth_login_loading : (locale === 'tr' ? 'Giriş yap' : 'Sign in')}
      </button>

      <p className="mt-2 text-[16px] leading-[1.6] text-[#525252]">
        {locale === 'tr' ? 'İşletme hesabınız yok mu?' : 'No business account yet?'}{' '}
        <Link href={withNext(`/${locale}/auth/register`, nextPath)} className={TEXT_LINK}>
          {locale === 'tr' ? '14 gün ücretsiz deneyin' : 'Start a 14-day free trial'}
        </Link>
      </p>
      {onCustomerSignIn ? null : (
        <p className="text-[16px] leading-[1.6] text-[#525252]">
          {locale === 'tr' ? 'Sadakat kartı müşterisi misiniz?' : 'Using a loyalty card?'}{' '}
          <a href={`/hesap/giris${locale === 'en' ? '?lang=en' : ''}`} className={TEXT_LINK}>
            {locale === 'tr' ? 'Müşteri girişi' : 'Customer sign-in'}
          </a>
        </p>
      )}
      <RecaptchaNotice locale={locale} />
    </form>
  );
}
