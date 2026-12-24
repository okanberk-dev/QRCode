'use client';

import ModuleTrialNote from '@/components/dashboard/plan/ModuleTrialNote';
import { formatFullDateTimeInTimeZone } from '@/lib/timezone';
import { useMenuCopy } from '../kit/useMenuCopy';

/** The end of the page: what saving does, when the menu last changed, and the trial line. */
export function MenuFootNote({
  isTr, published, updatedAt,
}: {
  isTr: boolean;
  published: boolean;
  updatedAt: string | Date | null | undefined;
}) {
  const copy = useMenuCopy();
  const locale = isTr ? 'tr' : 'en';
  return (
    <div className="space-y-1.5 text-[13px] leading-[1.55] text-pn-muted">
      {(published || updatedAt) && (
        <p>
          {published && copy.status.liveNote}{' '}
          {updatedAt && `${copy.fmt.lastChange(formatFullDateTimeInTimeZone(updatedAt, locale))}.`}
        </p>
      )}
      <ModuleTrialNote module="menu" locale={locale} />
    </div>
  );
}
