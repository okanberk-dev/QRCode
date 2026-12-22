'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import type { Locale } from '@/lib/translations';
import { getRecaptchaToken } from '@/lib/recaptcha-client';
import RecaptchaNotice from '@/components/RecaptchaNotice';
import { AlertBanner } from '@/components/ui';
import { BUTTON_DARK, FIELD, LABEL, NOTE, TEXT_LINK } from './auth-ui';

interface Props {
  locale: Locale;
}

export default function ResetPasswordForm({ locale }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlToken = searchParams.get('token') || '';

  const [token, setToken] = useState(urlToken);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!token) {
      setError(locale === 'tr'
        ? 'Sıfırlama bağlantısı eksik. Lütfen e-postadaki bağlantıyı kullanın veya yeni bir kod talep edin.'
        : 'Reset link is missing. Please use the link from your email or request a new code.');
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setError(locale === 'tr' ? 'Kod 6 haneli olmalıdır.' : 'Code must be 6 digits.');
      return;
    }
    if (password.length < 8) {
      setError(locale === 'tr' ? 'Şifre en az 8 karakter olmalıdır.' : 'Password must be at least 8 characters.');
      return;
    }

    setLoading(true);
    try {
      const recaptchaToken = await getRecaptchaToken('auth_reset_password');
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, code, newPassword: password, recaptchaToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || (locale === 'tr' ? 'Bir hata oluştu.' : 'An error occurred.'));
        setLoading(false);
        return;
      }

      setDone(true);
      setTimeout(() => router.push(`/${locale}/auth/login`), 2000);
    } catch {
      setError(locale === 'tr' ? 'Bağlantı hatası.' : 'Connection error.');
      setLoading(false);
    }
  };

  const isTr = locale === 'tr';

  if (done) {
    return (
      <div className={NOTE} role="status">
        <p className="text-[17px] font-semibold text-[#0A0A0A]">{isTr ? 'Şifreniz güncellendi' : 'Password updated'}</p>
        <p className="mt-1">{isTr ? 'Giriş sayfasına yönlendiriliyorsunuz…' : 'Taking you to the sign-in page…'}</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {error && <AlertBanner kind="danger">{error}</AlertBanner>}

      {!urlToken && (
        <div>
          <label htmlFor="reset-token" className={LABEL}>
            {isTr ? 'Sıfırlama bağlantısı' : 'Reset link'}
          </label>
          <input
            id="reset-token"
            type="text"
            required
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="next"
            value={token}
            onChange={(e) => setToken(e.target.value.trim())}
            aria-describedby="reset-token-hint"
            className={FIELD}
          />
          <p id="reset-token-hint" className="mt-2 text-[14px] leading-[1.5] text-[#6B6B6B]">
            {isTr
              ? 'E-postadaki “Şifreyi sıfırla” düğmesine tıklarsanız bu alan kendiliğinden dolar.'
              : 'Click “Reset password” in the e-mail and this field fills itself in.'}
          </p>
        </div>
      )}

      <div>
        <label htmlFor="reset-code" className={LABEL}>
          {isTr ? '6 haneli kod' : '6-digit code'}
        </label>
        <input
          id="reset-code"
          type="text"
          inputMode="numeric"
          pattern="\d{6}"
          maxLength={6}
          required
          autoComplete="one-time-code"
          enterKeyHint="next"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          className={`${FIELD} text-center text-[24px] font-medium tabular-nums tracking-[0.3em]`}
        />
      </div>

      <div>
        <label htmlFor="reset-password" className={LABEL}>
          {isTr ? 'Yeni şifre' : 'New password'}
        </label>
        <div className="relative">
          <input
            id="reset-password"
            type={showPassword ? 'text' : 'password'}
            required
            autoComplete="new-password"
            minLength={8}
            enterKeyHint="send"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby="reset-password-hint"
            className={`${FIELD} pr-14`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full text-[#6B6B6B] transition-colors hover:text-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]"
            aria-label={showPassword ? (isTr ? 'Şifreyi gizle' : 'Hide password') : isTr ? 'Şifreyi göster' : 'Show password'}
          >
            {showPassword ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
          </button>
        </div>
        <p id="reset-password-hint" className="mt-2 text-[14px] text-[#6B6B6B]">
          {isTr ? 'En az 8 karakter' : 'At least 8 characters'}
        </p>
      </div>

      <button type="submit" disabled={loading} className={BUTTON_DARK}>
        {loading ? <Loader2 className="animate-spin" size={18} aria-hidden /> : null}
        {loading ? (isTr ? 'Güncelleniyor…' : 'Updating…') : isTr ? 'Şifreyi güncelle' : 'Update password'}
      </button>

      <p className="text-[16px] leading-[1.6] text-[#525252]">
        {isTr ? 'Kodun süresi mi doldu?' : 'Code expired?'}{' '}
        <Link href={`/${locale}/auth/forgot-password`} className={TEXT_LINK}>
          {isTr ? 'Yeni kod iste' : 'Request a new code'}
        </Link>
        <br />
        {isTr ? 'Şifrenizi hatırladınız mı?' : 'Remembered your password?'}{' '}
        <Link href={`/${locale}/auth/login`} className={TEXT_LINK}>
          {isTr ? 'Giriş yapın' : 'Sign in'}
        </Link>
      </p>
      <RecaptchaNotice locale={locale} />
    </form>
  );
}
