// Google's own white button in the shape of ours (join page, and the owner's
// preview of it). No hooks.
import type { ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';
import { GoogleIcon } from '@/components/auth/auth-ui';

export default function GoogleJoinButton({ busy = false, label, ...rest }: { busy?: boolean; label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || busy}
      aria-busy={busy || undefined}
      className="cp-button border border-[#dadce0] !bg-white !text-[#1f1f1f]"
      data-size="big"
    >
      {busy ? (
        <Loader2 size={20} className="animate-spin" aria-hidden="true" />
      ) : (
        <GoogleIcon />
      )}
      {label}
    </button>
  );
}
