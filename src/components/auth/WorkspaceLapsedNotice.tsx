'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import type { LapseReason } from '@/lib/workspace-access';

/**
 * Shown by the owner dashboard layout to a team member whose workspace owner
 * has no running trial or plan (src/lib/workspace-access.ts). The member
 * cannot pay (checkout is owner only), so this says who can open the panel
 * again and offers a way out.
 */
export default function WorkspaceLapsedNotice({
  locale,
  reason,
}: {
  locale: 'tr' | 'en';
  reason: LapseReason;
}) {
  const [busy, setBusy] = useState(false);
  const tr = locale === 'tr';

  const signOut = async () => {
    setBusy(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      /* the cookie is cleared server-side; go to sign-in either way */
    }
    window.location.assign(`/${locale}/auth/login`);
  };

  const title = tr
    ? reason === 'trial'
      ? 'İşletme hesabının deneme süresi sona erdi'
      : 'İşletme hesabının paket süresi sona erdi'
    : reason === 'trial'
      ? "The business account's free trial has ended"
      : "The business account's plan has ended";

  return (
    <main className="bz-panel flex min-h-dvh items-center justify-center bg-pn-canvas px-4 py-10">
      <div className="w-full max-w-[460px] rounded-[24px] bg-white p-6 sm:p-8">
        <h1 className="text-[22px] font-semibold leading-tight text-pn-ink">{title}</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-[#525252]">
          {tr
            ? 'Panel, işletme sahibi bir paket seçtiğinde ya da paketini yenilediğinde yeniden açılır. Paketi yalnız işletme sahibi yönetebilir; lütfen kendisiyle iletişime geçin.'
            : 'The panel opens again once the business owner chooses or renews a plan. Only the owner can manage the plan; please get in touch with them.'}
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => void signOut()}
            disabled={busy}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#111110] px-5 text-[14px] font-medium text-white transition-colors hover:bg-[#2B2B2A] disabled:opacity-60"
          >
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
            {tr ? 'Çıkış yap' : 'Sign out'}
          </button>
          <Link
            href={`/${locale}`}
            className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#F6F6F6] px-5 text-[14px] font-medium text-pn-ink transition-colors hover:bg-[#EBEBEB]"
          >
            {tr ? 'Ana sayfa' : 'Home'}
          </Link>
        </div>
      </div>
    </main>
  );
}
