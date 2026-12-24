'use client';

import Link from 'next/link';
import type { MenuCopy } from '../menu-i18n';

/** First load failed (spec §12): what happened, "Tekrar dene" and the way back to the business. */
export function LoadErrorView({
  copy, message, onRetry, backHref,
}: {
  copy: MenuCopy;
  message: string | null;
  onRetry: () => void;
  backHref: string;
}) {
  return (
    <div className="mx-auto max-w-[640px] px-4 py-12 sm:px-7 lg:py-16">
      <div role="alert" className="bz-card p-5 sm:p-6">
        <h1 className="pn-card-title">{copy.errors.loadTitle}</h1>
        <p className="mt-1.5 text-[14px] leading-[1.6] text-pn-muted">{message ?? copy.errors.loadBody}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={onRetry} className="bz-btn-primary">
            {copy.errors.retry}
          </button>
          <Link href={backHref} className="bz-btn">
            {copy.errors.backToBusiness}
          </Link>
        </div>
      </div>
    </div>
  );
}
