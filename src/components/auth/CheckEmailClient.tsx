'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { AlertBanner } from '@/components/ui';
import { BUTTON_LINE, NOTE, TEXT_LINK } from './auth-ui';
import type { Locale } from '@/lib/translations';

function CheckEmailInner({ locale }: { locale: Locale }) {
  const searchParams = useSearchParams();
  const email = searchParams.get('email') ?? '';
  const isTr = locale === 'tr';

  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onResend = async () => {
    if (!email || resending) return;
    setResending(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/resend-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, locale }),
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
      // Show success then re-enable button after 60s.
      setTimeout(() => setResent(false), 60_000);
    } catch (err) {
      setError(err instanceof Error ? err.message : isTr ? 'E-posta gönderilemedi.' : 'The e-mail could not be sent.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className={NOTE}>
        {email ? (
          <>
            {isTr ? 'Gönderdiğimiz adres: ' : 'Sent to: '}
            <strong className="break-all font-semibold text-[#0A0A0A]">{email}</strong>
            <br />
          </>
        ) : null}
        {isTr
          ? 'Gelen kutunuzda görmezseniz istenmeyen e-posta klasörüne bakın.'
          : 'If it is not in your inbox, check the spam folder.'}
      </p>

      {error && (
        <AlertBanner kind="danger" onDismiss={() => setError(null)}>
          {error}
        </AlertBanner>
      )}

      {resent ? (
        <p className={NOTE} role="status">
          {isTr ? 'Yeni bir e-posta gönderdik.' : 'We sent a new e-mail.'}
        </p>
      ) : (
        <button type="button" onClick={onResend} disabled={resending || !email} className={BUTTON_LINE}>
          {resending ? <Loader2 size={18} className="animate-spin" aria-hidden /> : null}
          {isTr ? 'E-postayı tekrar gönder' : 'Send the e-mail again'}
        </button>
      )}

      <p className="pt-2 text-[16px]">
        <Link href={`/${locale}/auth/login`} className={TEXT_LINK}>
          {isTr ? 'Giriş sayfasına dön' : 'Back to sign in'}
        </Link>
      </p>
    </div>
  );
}

export default function CheckEmailClient({ locale }: { locale: Locale }) {
  return (
    <Suspense
      fallback={
        <p className="flex items-center gap-2.5 text-[16px] text-[#525252]">
          <Loader2 size={18} className="animate-spin" aria-hidden />
          {locale === 'tr' ? 'Yükleniyor…' : 'Loading…'}
        </p>
      }
    >
      <CheckEmailInner locale={locale} />
    </Suspense>
  );
}
