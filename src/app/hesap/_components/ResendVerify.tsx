'use client';

import { useState } from 'react';
import { Button } from '@/components/loyalty/customer/pieces';
import { ACCOUNT_COPY, accountError, customerApi, errorCode, type AccountLocale } from '../account-copy';

/** Sends the e-mail that confirms the address, and says that it did. */
export function ResendVerify({ locale }: { locale: AccountLocale }) {
  const c = ACCOUNT_COPY[locale];
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  if (said) {
    return (
      <p role="status" className="flex min-h-[48px] items-center text-[15px] font-medium">
        {said}
      </p>
    );
  }
  return (
    <Button
      busy={busy}
      onClick={async () => {
        setBusy(true);
        const answer = await customerApi('/api/customer/auth/resend-verify', { body: {} }).then(
          () => c.verifySent,
          (err: unknown) => accountError(c, errorCode(err)),
        );
        setBusy(false);
        setSaid(answer);
      }}
    >
      {c.verifySend}
    </Button>
  );
}
