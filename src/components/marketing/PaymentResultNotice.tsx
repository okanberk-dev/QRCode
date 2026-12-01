'use client';

import { useEffect, useState } from 'react';
import { AlertBanner } from '@/components/ui/AlertBanner';
import { paymentResultMessage, type PaymentNoticeKind } from '@/lib/billing/payment-result-copy';

/**
 * Notices on /pricing, read from the URL after mount (the page stays
 * statically rendered):
 *   • `?trial=expired` / `?plan=expired` — the dashboard sends an owner whose
 *     trial or paid card period ended here (src/app/[locale]/dashboard/layout.tsx).
 *     The parameter stays in the URL: the state lasts until they pay.
 *   • `?payment=<status>` — the result of a card payment (success, failed,
 *     pending, review) or a refused checkout (unavailable, owner_only,
 *     plan_too_small, rate_limited); copy in payment-result-copy.ts. The
 *     return route sends a lapsed owner here (`?plan=expired&payment=<status>`)
 *     because the dashboard would bounce them to /pricing and drop the result
 *     (billing spec §8.6). Dropped from the URL so a reload does not repeat it.
 */

const LAPSED = {
  trial: {
    tr: 'Deneme süreniz bitti. QR kodlarınız ve verileriniz duruyor; bir paket seçip kaldığınız yerden devam edin.',
    en: 'Your free trial has ended. Your QR codes and data are still here; choose a plan to pick up where you left off.',
  },
  plan: {
    tr: 'Ödediğiniz dönem bitti. QR kodlarınız ve verileriniz duruyor; bir paket seçip kaldığınız yerden devam edin.',
    en: 'Your paid period has ended. Your QR codes and data are still here; choose a plan to pick up where you left off.',
  },
} as const;

export default function PaymentResultNotice({ locale }: { locale: 'tr' | 'en' }) {
  const [notice, setNotice] = useState<{ kind: PaymentNoticeKind; message: string } | null>(null);
  const [lapsed, setLapsed] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('payment');
    const reason =
      params.get('trial') === 'expired' ? 'trial' : params.get('plan') === 'expired' ? 'plan' : null;
    // A successful payment ends the lapse; the stale flag is not shown next to it.
    if (reason && status !== 'success') setLapsed(LAPSED[reason][locale]);
    if (!status) return;
    setNotice(paymentResultMessage(status, locale));
    params.delete('payment');
    if (status === 'success') {
      params.delete('trial');
      params.delete('plan');
    }
    const qs = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
  }, [locale]);

  if (!notice && !lapsed) return null;
  return (
    <div className="mx-auto w-full max-w-[1040px] space-y-3 px-4 pt-6 sm:px-7">
      {lapsed ? (
        <AlertBanner kind="info" onDismiss={() => setLapsed(null)}>
          {lapsed}
        </AlertBanner>
      ) : null}
      {notice ? (
        <AlertBanner kind={notice.kind === 'success' ? 'success' : 'danger'} onDismiss={() => setNotice(null)}>
          {notice.message}
        </AlertBanner>
      ) : null}
    </div>
  );
}
