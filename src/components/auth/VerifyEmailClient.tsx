'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { AlertBanner } from '@/components/ui';
import { BUTTON_DARK, BUTTON_LINE, NOTE } from './auth-ui';
import type { Locale } from '@/lib/translations';

type Status = 'loading' | 'success' | 'expired' | 'invalid' | 'already' | 'server_error';

function VerifyEmailInner({ locale }: { locale: Locale }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const isTr = locale === 'tr';

  const [status, setStatus] = useState<Status>('loading');
  const [recipient, setRecipient] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [resendError, setResendError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const verify = async () => {
      if (!token) {
        if (!cancelled) setStatus('invalid');
        return;
      }
      try {
        const res = await fetch(`/api/auth/verify-email?token=${encodeURIComponent(token)}`);
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;

        if (res.ok && data.ok) {
          if (data.alreadyVerified) {
            setStatus('already');
            return;
          }
          setStatus('success');
          // Brief celebratory pause then auto-redirect to dashboard.
          setTimeout(() => {
            router.push(data.redirectTo || `/${locale}/dashboard`);
            router.refresh();
          }, 1200);
          return;
        }

        if (data.error === 'expired') {
          setRecipient(data.email ?? null);
          setStatus('expired');
          return;
        }
        if (data.error === 'invalid_token') {
          setStatus('invalid');
          return;
        }
        setStatus('server_error');
      } catch {
        if (!cancelled) setStatus('server_error');
      }
    };
    void verify();
    return () => {
      cancelled = true;
    };
  }, [token, locale, router]);

  const onResend = async () => {
    if (!recipient) return;
    setResending(true);
    setResendError(null);
    try {
      const res = await fetch('/api/auth/resend-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: recipient, locale }),
      });
      if (res.status === 429) {
        const data = await res.json().catch(() => ({}));
        const seconds = data.retryAfter ?? 60;
        throw new Error(
          isTr
            ? `Yeniden göndermek için ${seconds} saniye bekleyin.`
            : `Wait ${seconds} seconds before sending again.`,
        );
      }
      if (!res.ok) {
        throw new Error(isTr ? 'E-posta gönderilemedi. Lütfen tekrar deneyin.' : 'The e-mail could not be sent. Please try again.');
      }
      setResent(true);
    } catch (err) {
      setResendError(err instanceof Error ? err.message : isTr ? 'E-posta gönderilemedi.' : 'The e-mail could not be sent.');
    } finally {
      setResending(false);
    }
  };

  const signInButton = (
    <Link href={`/${locale}/auth/login`} className={BUTTON_LINE}>
      {isTr ? 'Giriş sayfasına git' : 'Go to sign in'}
    </Link>
  );

  if (status === 'loading') {
    return (
      <p className="flex items-center gap-2.5 text-[16px] text-[#525252]" role="status">
        <Loader2 size={18} className="animate-spin" aria-hidden />
        {isTr ? 'Bağlantı kontrol ediliyor…' : 'Checking the link…'}
      </p>
    );
  }

  if (status === 'success') {
    return (
      <div className={NOTE} role="status">
        <p className="text-[17px] font-semibold text-[#0A0A0A]">{isTr ? 'E-postanız onaylandı' : 'Your e-mail is verified'}</p>
        <p className="mt-1">{isTr ? 'Panele yönlendiriliyorsunuz…' : 'Taking you to your panel…'}</p>
      </div>
    );
  }

  if (status === 'already') {
    return (
      <div className="space-y-4">
        <p className={NOTE}>
          {isTr ? 'Bu hesap daha önce onaylanmış. Giriş yapabilirsiniz.' : 'This account is already verified. You can sign in.'}
        </p>
        <Link href={`/${locale}/auth/login`} className={BUTTON_DARK}>
          {isTr ? 'Giriş yap' : 'Sign in'}
        </Link>
      </div>
    );
  }

  if (status === 'expired') {
    return (
      <div className="space-y-4">
        {resent ? (
          <p className={NOTE} role="status">
            {isTr ? 'Yeni bir onay e-postası gönderdik.' : 'We sent a new verification e-mail.'}
          </p>
        ) : (
          <>
            <p className={NOTE}>
              {isTr ? 'Bağlantının süresi dolmuş. Size yeni bir e-posta gönderebiliriz.' : 'The link has expired. We can send you a new e-mail.'}
            </p>
            {resendError && <AlertBanner kind="danger">{resendError}</AlertBanner>}
            <button type="button" onClick={onResend} disabled={resending || !recipient} className={BUTTON_DARK}>
              {resending ? <Loader2 size={18} className="animate-spin" aria-hidden /> : null}
              {isTr ? 'Yeni e-posta gönder' : 'Send a new e-mail'}
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <AlertBanner kind="danger">
        {status === 'invalid'
          ? isTr
            ? 'Bu bağlantı geçerli değil. Adresin bir kısmı eksik kopyalanmış olabilir; e-postadaki bağlantıya yeniden tıklayın.'
            : 'This link is not valid. Part of the address may be missing; click the link in the e-mail again.'
          : isTr
            ? 'E-postanızı şu anda onaylayamadık. Lütfen birkaç dakika sonra tekrar deneyin.'
            : 'We could not verify your e-mail right now. Please try again in a few minutes.'}
      </AlertBanner>
      {signInButton}
    </div>
  );
}

export default function VerifyEmailClient({ locale }: { locale: Locale }) {
  return (
    <Suspense
      fallback={
        <p className="flex items-center gap-2.5 text-[16px] text-[#525252]">
          <Loader2 size={18} className="animate-spin" aria-hidden />
          {locale === 'tr' ? 'Yükleniyor…' : 'Loading…'}
        </p>
      }
    >
      <VerifyEmailInner locale={locale} />
    </Suspense>
  );
}
