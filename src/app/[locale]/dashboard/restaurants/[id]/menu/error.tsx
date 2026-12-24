'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { reportBoundaryError, scheduleTransientRetry } from '@/lib/error-boundary';
import { getMenuCopy } from './_components/menu-i18n';

export default function MenuBuilderError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const params = useParams();
  const locale = params?.locale === 'en' ? 'en' : 'tr';
  const copy = getMenuCopy(locale);

  useEffect(() => {
    reportBoundaryError('menu-builder-error-boundary', error);
    return scheduleTransientRetry('menu-builder', error, reset);
  }, [error, reset]);

  return (
    <div className="mx-auto max-w-[640px] px-4 py-12 sm:px-7 lg:py-16">
      <div role="alert" className="bz-card p-5 sm:p-6">
        <h1 className="pn-card-title">{copy.errors.boundaryTitle}</h1>
        <p className="mt-1.5 text-[14px] leading-[1.6] text-pn-muted">{copy.errors.boundaryBody}</p>
        {error.digest && <p className="mt-1.5 text-[13px] text-pn-muted">ref: {error.digest}</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={reset} className="bz-btn-primary">
            {copy.errors.retry}
          </button>
          {/* There is no menu list to go back to (the menu hub only opens this builder). */}
          <Link href={`/${locale}/dashboard`} className="bz-btn">
            {copy.errors.backToDashboard}
          </Link>
        </div>
      </div>
    </div>
  );
}
