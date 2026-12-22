'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import type { Locale } from '@/lib/translations';
import { getRecaptchaToken } from '@/lib/recaptcha-client';
import RecaptchaNotice from '@/components/RecaptchaNotice';
import { AlertBanner } from '@/components/ui';
import { BUTTON_DARK, BUTTON_LINE, FIELD, LABEL, NOTE, TEXT_LINK } from './auth-ui';

interface Props {
  locale: Locale;
}

export default function ForgotPasswordForm({ locale }: Props) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [token, setToken] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const recaptchaToken = await getRecaptchaToken('auth_forgot_password');
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, locale, recaptchaToken }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || (locale === 'tr' ? 'Bir hata oluştu.' : 'An error occurred.'));
        setLoading(false);
        return;
      }

      setSent(true);
      if (data.token) {
        setToken(data.token);
      }
    } catch {
      setError(locale === 'tr' ? 'Bağlantı hatası.' : 'Connection error.');
    } finally {
      setLoading(false);
    }
  };

  const isTr = locale === 'tr';
  const signIn = (
    <p className="text-[16px] leading-[1.6] text-[#525252]">
      {isTr ? 'Şifrenizi hatırladınız mı?' : 'Remembered it?'}{' '}
      <Link href={`/${locale}/auth/login`} className={TEXT_LINK}>
        {isTr ? 'Giriş yap' : 'Sign in'}
      </Link>
    </p>
  );

  if (sent) {
    return (
      <div className="flex flex-col gap-4">
        <div className={NOTE} role="status">
          <p className="text-[17px] font-semibold text-[#0A0A0A]">{isTr ? 'E-postayı gönderdik' : 'E-mail sent'}</p>
          <p className="mt-1">
            {isTr
              ? 'E-postadaki bağlantı ve 6 haneli kod 30 dakika geçerlidir. Gelen kutunuzda görmezseniz istenmeyen e-posta klasörüne bakın.'
              : 'The link and the 6-digit code in the e-mail are valid for 30 minutes. If it is not in your inbox, check the spam folder.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.push(`/${locale}/auth/reset-password${token ? `?token=${encodeURIComponent(token)}` : ''}`)}
          className={BUTTON_DARK}
        >
          {isTr ? 'Kodu gir' : 'Enter the code'}
        </button>
        <button
          type="button"
          onClick={() => {
            setSent(false);
            setToken('');
            setEmail('');
          }}
          className={BUTTON_LINE}
        >
          {isTr ? 'Farklı bir e-posta dene' : 'Try a different e-mail'}
        </button>
        {signIn}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {error && <AlertBanner kind="danger">{error}</AlertBanner>}
      <div>
        <label htmlFor="forgot-email" className={LABEL}>
          {isTr ? 'E-posta' : 'E-mail'}
        </label>
        <input
          id="forgot-email"
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={isTr ? 'ornek@isletmeniz.com' : 'you@yourbusiness.com'}
          className={FIELD}
        />
      </div>
      <button type="submit" disabled={loading} className={BUTTON_DARK}>
        {loading ? <Loader2 className="animate-spin" size={18} aria-hidden /> : null}
        {loading ? (isTr ? 'Gönderiliyor…' : 'Sending…') : isTr ? 'Bağlantı gönder' : 'Send reset link'}
      </button>
      {signIn}
      <RecaptchaNotice locale={locale} />
    </form>
  );
}
