'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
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
import { readNextParam, withNext } from '@/lib/safe-next';
import { signupTouchForRegister } from '@/lib/signup-source';
import { TRIAL_FACTS } from '@/lib/company-constants';
import { BUTTON_DARK, BUTTON_LINE, CHECKBOX, FIELD, GoogleIcon, LABEL, OrDivider, TEXT_LINK } from './auth-ui';

/** One consent line: the tick box and its sentence. */
function Consent({
  id,
  checked,
  onChange,
  required = false,
  children,
}: {
  id: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3 text-[15px] leading-[1.55] text-[#525252]">
      <input id={id} type="checkbox" required={required} checked={checked} onChange={(e) => onChange(e.target.checked)} className={CHECKBOX} />
      <span>{children}</span>
    </label>
  );
}

interface RegisterFormProps {
  locale: Locale;
  t: {
    auth_register_title: string;
    auth_register_subtitle: string;
    auth_trial_badge: string;
    auth_no_cc: string;
    auth_name: string;
    auth_email: string;
    auth_password: string;
    auth_kvkk_consent: string;
    auth_terms_consent_1: string;
    auth_terms_consent_2: string;
    auth_terms_consent_3: string;
    auth_terms_consent_4: string;
    auth_terms_consent_5: string;
    auth_register_btn: string;
    auth_register_loading: string;
    auth_has_account: string;
    auth_login_link: string;
    feedback_kvkk_text?: string;
  };
}

export default function RegisterForm({ locale, t }: RegisterFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Davet maili'nden gelen kullanıcı için: email + inviteToken query parametreleriyle
  // formu pre-fill et (Faz 4 § auto-activate akışı). Token register handler'a
  // body'de geçer; başarılı kayıttan sonra TeamMember status invited→active.
  const inviteToken = searchParams.get('inviteToken') ?? '';
  const inviteEmail = searchParams.get('email') ?? '';
  // Deep link to continue after sign-up (e.g. a plan's checkout from /pricing):
  // `?next=` or `?redirect=`, same-origin paths only. Without one, the usual
  // onboarding flow runs.
  const nextPath = readNextParam(searchParams);

  const [loading, setLoading] = useState(false);
  // Google button feedback: 'popup' while the Google window is open,
  // 'finalizing' while our /api/auth/google round-trip runs.
  const [googleStage, setGoogleStage] = useState<'idle' | 'popup' | 'finalizing'>('idle');
  // A newer click supersedes an older pending popup (Firebase cancels it with
  // `auth/cancelled-popup-request`); only the latest attempt may touch the UI.
  const googleAttemptRef = useRef(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({ name: '', email: inviteEmail, password: '', website: '' });

  // Stage 31b §38.108 — KVKK §10 + 6502 sayılı TKHK m.4 uyumlu üyelik onayı
  // checkbox UI. Eski davranış (`recordConsentBatch` implicit log atıyordu —
  // CLAUDE.md §21.27) UI'da görünür değildi → "kullanıcı görmediği belgelere
  // onay vermiş sayılıyor" hukuki ihlal. 3 zorunlu (kullanım şartları +
  // gizlilik politikası + KVKK aydınlatma) + 1 opsiyonel (ticari ileti / ETK
  // m.6 default OFF — KVKK Açık Rıza + GDPR Art.7).
  const [consentTerms, setConsentTerms] = useState(false);
  const [consentPrivacy, setConsentPrivacy] = useState(false);
  const [consentKvkk, setConsentKvkk] = useState(false);
  const [consentMarketing, setConsentMarketing] = useState(false);
  // §45 — Yanıt/içerik sorumluluğu onayı. Ayrı zorunlu checkbox: kullanıcı
  // Buaze üzerinden göndereceği tüm yanıt/mesaj içeriğinden bizzat sorumlu
  // olduğunu ve tehdit/hakaret/iftira/yasa dışı ifade içermeyeceğini kabul
  // eder. Backing document: Kabul Edilebilir Kullanım Politikası (mevcut,
  // seeded legal doc — yeni içerik yazılmadı, mevcut kapsamlı belge reuse
  // edildi).
  const [consentContentResponsibility, setConsentContentResponsibility] = useState(false);
  const allRequiredConsentsGiven =
    consentTerms && consentPrivacy && consentKvkk && consentContentResponsibility;

  // Email query'si ile gelmişse field'ı locked tut + bilgilendirici notice göster.
  useEffect(() => {
    if (inviteEmail && !form.email) {
      setForm((prev) => ({ ...prev, email: inviteEmail }));
    }
    if (inviteToken && !notice) {
      setNotice(
        locale === 'tr'
          ? 'Bu adres bir Buaze ekibine davet edildi. Hesabınızı oluşturduğunuzda davet kendiliğinden kabul edilir.'
          : 'This email was invited to a Buaze team. The invite is auto-accepted on register.',
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inviteEmail, inviteToken]);

  const finalizeGoogleSignUp = async (idToken: string) => {
    setLoading(true);
    setGoogleStage('finalizing');
    // Prefetched when the popup opened (handleGoogleSignUp) — usually ready.
    const recaptchaToken = await takeRecaptchaToken('auth_google');
    let res: Response;
    let data: { error?: string; isNewUser?: boolean; onboardingCompleted?: boolean };
    try {
      res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, recaptchaToken, locale, signupSource: signupTouchForRegister() }),
      });
      data = await res.json();
    } catch {
      setError(locale === 'tr' ? 'Bağlantı hatası. Lütfen tekrar deneyin.' : 'Connection error. Please try again.');
      setLoading(false);
      setGoogleStage('idle');
      return;
    }
    if (!res.ok) {
      setError(data.error || (locale === 'tr' ? 'Google ile kayıt başarısız oldu.' : 'Google sign-up failed.'));
      setLoading(false);
      setGoogleStage('idle');
      return;
    }
    if (nextPath) {
      // Full navigation: the target may be a route handler (checkout).
      window.location.href = nextPath;
      return;
    }
    const target = data.onboardingCompleted && !data.isNewUser
      ? `/${locale}/dashboard`
      : `/${locale}/onboarding`;
    router.push(target);
    router.refresh();
  };

  useEffect(() => {
    let cancelled = false;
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
        await finalizeGoogleSignUp(idToken);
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

  const handleGoogleSignUp = async () => {
    const attempt = ++googleAttemptRef.current;
    const isCurrent = () => attempt === googleAttemptRef.current;
    setError('');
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
            ? 'Google ile kayıt henüz aktif değil. Lütfen e-posta ile devam edin.'
            : 'Google sign-up is not active yet. Please continue with email.'
        );
        setLoading(false);
        setGoogleStage('idle');
        return;
      }
      if (result.status === 'idToken') {
        await finalizeGoogleSignUp(result.idToken);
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
      console.error('[google-signup]', err);
      const { getFirebaseErrorMessage } = await import('@/lib/firebase-client');
      setError(getFirebaseErrorMessage(err, locale));
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    // Stage 31b §38.108 — UI gate (defense-in-depth; native `required` attr
    // de aynı submit'i bloklar; aksi halde server-side fail-soft fallback).
    if (!allRequiredConsentsGiven) {
      setError(
        locale === 'tr'
          ? 'Devam etmek için Kullanım Şartları, Gizlilik Politikası, KVKK Aydınlatma Metni ve İçerik Sorumluluğu onaylarını işaretleyin.'
          : 'You must accept Terms of Service, Privacy Policy, KVKK Privacy Notice and Content Responsibility to continue.',
      );
      return;
    }
    setLoading(true);

    try {
      const recaptchaToken = await getRecaptchaToken('auth_register');
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          recaptchaToken,
          locale,
          // First-touch attribution (CLAUDE.md §31.6): short labels only.
          signupSource: signupTouchForRegister(),
          // Stage 31b §38.108 — opsiyonel ETK m.6 ticari ileti opt-in.
          // Default false (KVKK Açık Rıza + GDPR Art.7); kullanıcı checkbox
          // ile bilinçli olarak işaretlerse server `recordConsent` log atar.
          marketingConsent: consentMarketing,
          // §45 — server her durumda `kabul-edilebilir-kullanim` onayını
          // log'lar (defense-in-depth); bu flag'in kendisi sadece client-side
          // gate için kullanılıyor, sunucu ekstra bir input beklemiyor.

          // Faz 4 § auto-activate — register handler'ı email match + token
          // valid ise TeamMember status'ünü 'active' yapar.
          ...(inviteToken ? { inviteToken } : {}),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || (locale === 'tr' ? 'Bir hata oluştu.' : 'An error occurred.'));
        setLoading(false);
        return;
      }

      if (nextPath) {
        // Deep link (e.g. a plan's checkout): full navigation, onboarding later.
        window.location.href = nextPath;
        return;
      }
      // Davet üzerinden geliyorsa onboarding'i atla, doğrudan dashboard'a.
      // Davet maili'ndeki workspace'in bir parçası artık — yeni işletme
      // kurulum akışına ihtiyaç yok.
      const target = data.invitedAccepted ? `/${locale}/dashboard` : `/${locale}/onboarding`;
      router.push(target);
      router.refresh();
    } catch {
      setError(locale === 'tr' ? 'Bağlantı hatası. Lütfen tekrar deneyin.' : 'Connection error. Please try again.');
      setLoading(false);
    }
  };

  // The business itself is added in onboarding (the register API never read a
  // business name), so the form asks only for what the account needs.
  const fields = [
    { key: 'name' as const, label: locale === 'tr' ? 'Ad soyad' : 'Full name', placeholder: undefined, type: 'text', autoComplete: 'name', required: true },
    { key: 'email' as const, label: locale === 'tr' ? 'E-posta' : 'E-mail', placeholder: locale === 'tr' ? 'ornek@isletmeniz.com' : 'you@yourbusiness.com', type: 'email', autoComplete: 'email', required: true },
  ];

  const isTr = locale === 'tr';
  const doc = (href: string, label: string) => (
    <Link href={href} target="_blank" rel="noopener" className="text-[#0A0A0A] underline underline-offset-2">
      {label}
    </Link>
  );

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {error && <AlertBanner kind="danger">{error}</AlertBanner>}
      {notice && !error && <AlertBanner kind="lime">{notice}</AlertBanner>}

      <button type="button" onClick={handleGoogleSignUp} disabled={loading} className={BUTTON_LINE}>
        {googleStage === 'idle' ? <GoogleIcon /> : <Loader2 size={18} className="animate-spin text-[#737373]" aria-hidden />}
        <span aria-live="polite">
          {googleStage === 'popup'
            ? (isTr ? 'Google penceresinde devam edin…' : 'Continue in the Google window…')
            : googleStage === 'finalizing'
              ? (isTr ? 'Giriş yapılıyor…' : 'Signing you in…')
              : (isTr ? 'Google ile kayıt ol' : 'Sign up with Google')}
        </span>
      </button>

      <OrDivider locale={locale} />

      {fields.map((f) => (
        <div key={f.key}>
          <label htmlFor={`reg-${f.key}`} className={LABEL}>
            {f.label}
          </label>
          <input
            id={`reg-${f.key}`}
            type={f.type}
            required={f.required}
            autoComplete={f.autoComplete}
            inputMode={f.type === 'email' ? 'email' : undefined}
            autoCapitalize={f.type === 'email' ? 'off' : 'words'}
            autoCorrect={f.type === 'email' ? 'off' : undefined}
            spellCheck={f.type === 'email' ? false : undefined}
            enterKeyHint="next"
            value={form[f.key]}
            onChange={(e) => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
            placeholder={f.placeholder}
            className={FIELD}
          />
        </div>
      ))}

      <div>
        <label htmlFor="reg-password" className={LABEL}>
          {isTr ? 'Şifre' : 'Password'}
        </label>
        <div className="relative">
          <input
            id="reg-password"
            type={showPassword ? 'text' : 'password'}
            required
            minLength={8}
            autoComplete="new-password"
            enterKeyHint="send"
            value={form.password}
            onChange={(e) => setForm(prev => ({ ...prev, password: e.target.value }))}
            aria-describedby="reg-password-hint"
            className={`${FIELD} pr-14`}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full text-[#6B6B6B] transition-colors hover:text-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]"
            aria-label={showPassword ? (isTr ? 'Şifreyi gizle' : 'Hide password') : isTr ? 'Şifreyi göster' : 'Show password'}
          >
            {showPassword ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
          </button>
        </div>
        <p id="reg-password-hint" className="mt-2 text-[14px] text-[#6B6B6B]">
          {isTr ? 'En az 8 karakter' : 'At least 8 characters'}
        </p>
      </div>

      {/* Honeypot field - invisible to humans */}
      <div className="opacity-0 absolute -z-10 pointer-events-none" aria-hidden="true">
        <label htmlFor="reg-website">Website</label>
        <input
          id="reg-website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={form.website}
          onChange={(e) => setForm(prev => ({ ...prev, website: e.target.value }))}
        />
      </div>

      {/* Four required consents and one optional (commercial messages, off by
          default: explicit consent under KVKK / ETK Art. 6). The submit button
          and the browser's own `required` both hold the form until they are given. */}
      <fieldset className="space-y-3.5 border-t border-[#E4E4E0] pt-5">
        <legend className="sr-only">{isTr ? 'Yasal onaylar' : 'Legal consents'}</legend>
        <Consent id="reg-consent-terms" required checked={consentTerms} onChange={setConsentTerms}>
          {isTr ? (
            <>{doc('/tr/terms', 'Kullanım Şartları')}&apos;nı okudum ve onaylıyorum.</>
          ) : (
            <>I have read and agree to the {doc('/en/terms', 'Terms of Service')}.</>
          )}
        </Consent>
        <Consent id="reg-consent-privacy" required checked={consentPrivacy} onChange={setConsentPrivacy}>
          {isTr ? (
            <>{doc('/tr/gizlilik', 'Gizlilik Politikası')}&apos;nı okudum ve onaylıyorum.</>
          ) : (
            <>I have read and agree to the {doc('/en/privacy', 'Privacy Policy')}.</>
          )}
        </Consent>
        <Consent id="reg-consent-kvkk" required checked={consentKvkk} onChange={setConsentKvkk}>
          {isTr ? (
            <>
              {doc('/tr/kvkk', 'KVKK Aydınlatma Metni')}&apos;ni okudum ve kişisel verilerimin işlenmesine ilişkin
              bilgilendirildim.
            </>
          ) : (
            <>I have read the {doc('/en/kvkk', 'KVKK Privacy Notice')} and understand how my personal data is processed.</>
          )}
        </Consent>
        <Consent id="reg-consent-content" required checked={consentContentResponsibility} onChange={setConsentContentResponsibility}>
          {isTr ? (
            <>
              Buaze üzerinden gönderdiğim tüm yanıt ve mesajların içeriğinden bizzat sorumlu olduğumu; bu içeriklerin
              tehdit, hakaret, iftira veya yasa dışı bir ifade içermeyeceğini kabul ederim (
              {doc('/tr/kabul-edilebilir-kullanim', 'Kabul Edilebilir Kullanım Politikası')}).
            </>
          ) : (
            <>
              I confirm I am solely responsible for the content of every reply and message I send through Buaze, and that it
              will not contain a threat, insult, defamation, or unlawful statement (
              {doc('/en/kabul-edilebilir-kullanim', 'Acceptable Use Policy')}).
            </>
          )}
        </Consent>
        <Consent id="reg-consent-marketing" checked={consentMarketing} onChange={setConsentMarketing}>
          {isTr ? (
            <>
              İsteğe bağlı: Buaze&apos;den ürün güncellemeleri, kampanya ve özel teklif içeren ticari iletiler (e-posta, SMS)
              almak istiyorum. Bu onayı {doc('/tr/ticari-ileti', 'iletişim tercihleri')} sayfasından dilediğimde geri
              alabilirim.
            </>
          ) : (
            <>
              Optional: I would like to receive product updates, campaigns and special offers from Buaze (email, SMS). I can
              withdraw this consent anytime via the {doc('/en/ticari-ileti', 'communication preferences')} page.
            </>
          )}
        </Consent>
      </fieldset>

      <button type="submit" id="register-submit-btn" disabled={loading || !allRequiredConsentsGiven} className={BUTTON_DARK}>
        {loading ? <Loader2 className="animate-spin" size={18} aria-hidden /> : null}
        {loading
          ? t.auth_register_loading
          : inviteToken
            ? (isTr ? 'Hesabı oluştur ve katıl' : 'Create account and join')
            : (isTr ? '14 gün ücretsiz deneyin' : 'Start your 14-day free trial')}
      </button>
      {inviteToken ? null : (
        <p className="-mt-2 text-[15px] leading-[1.5] text-[#525252]">{TRIAL_FACTS[locale].slice(1).join('. ')}.</p>
      )}

      <p className="text-[16px] leading-[1.6] text-[#525252]">
        {isTr ? 'Hesabınız var mı?' : 'Already have an account?'}{' '}
        <Link href={withNext(`/${locale}/auth/login`, nextPath)} className={TEXT_LINK}>
          {isTr ? 'Giriş yap' : 'Sign in'}
        </Link>
      </p>
      <RecaptchaNotice locale={locale} />
    </form>
  );
}
