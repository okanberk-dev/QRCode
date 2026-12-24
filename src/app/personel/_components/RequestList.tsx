'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { send } from '@/app/mesai/_lib/send';
import type { RequestView } from '@/lib/staff-request-rules';
import { rangeWords } from '@/lib/staff-words';
import { staffCopy, staffError } from '../_lib/copy';

const TONE = { open: undefined, approved: 'good', declined: 'bad', withdrawn: undefined } as const;

/** What they asked for and what came of it. */
export default function RequestList({ locale, requests }: { locale: 'tr' | 'en'; requests: RequestView[] }) {
  const t = staffCopy(locale);
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function withdraw(id: string) {
    setBusy(id);
    setError(null);
    const res = await send('/personel/api/requests/withdraw', { id });
    setBusy(null);
    if (!res.ok) setError(staffError(t, res.code, res.data));
    router.refresh();
  }

  return (
    <section className="sp-card mt-4 !pb-2">
      <h2 className="sp-label">{t.plan.requests}</h2>
      {error && (
        <p className="ms-alert mt-3" role="alert">
          {error}
        </p>
      )}
      <ul className="sp-list mt-1">
        {requests.map((request) => (
          <li key={request.id} className="flex min-h-[60px] flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
            <span className="min-w-0 flex-1 basis-[180px]">
              <span className="block text-[16px] font-medium leading-[1.3]">{rangeWords(request, locale)}</span>
              <span className="block text-[14px] leading-[1.4] text-[var(--ms-muted)]">{request.answer ? `${t.kind[request.kind]}: ${request.answer}` : t.kind[request.kind]}</span>
            </span>
            <span className="sp-chip" data-tone={TONE[request.status]}>
              {t.status[request.status]}
            </span>
            {request.status === 'open' && (
              <button type="button" className="ms-link" onClick={() => withdraw(request.id)} disabled={busy !== null}>
                {busy === request.id ? t.withdrawing : t.withdraw}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
