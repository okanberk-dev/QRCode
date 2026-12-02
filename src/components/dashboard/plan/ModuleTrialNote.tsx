'use client';

import Link from 'next/link';
import { Info } from 'lucide-react';
import type { PlanModuleKey } from '@/lib/plan-modules-catalog';
import { useModuleOverview } from './useModuleOverview';
import { trialNoteContent } from './module-notes';

/**
 * One calm line on a module page during the 14-day trial (CLAUDE.md §5.2,
 * §15.2): the module is on now and is paid after the trial, with how to keep
 * it (a plan, or a plan plus the module). Links to the module list and, for
 * the owner, straight to the checkout. Shows nothing outside the trial, for
 * viewers, while loading or on error (src/components/dashboard/plan/module-notes.ts).
 */
const LINK =
  'inline-flex min-h-11 items-center text-[13px] font-medium text-pn-ink underline decoration-[#C9C9C9] underline-offset-4 hover:decoration-pn-ink pointer-fine:min-h-7';

export default function ModuleTrialNote({
  module,
  locale,
  className = '',
}: {
  module: PlanModuleKey;
  locale: 'tr' | 'en';
  className?: string;
}) {
  const { data } = useModuleOverview(locale);
  const content = trialNoteContent(data, module, locale);
  if (!content) return null;

  return (
    <div role="note" className={`flex items-start gap-2.5 rounded-[16px] bg-pn-accent-soft px-3.5 pt-2.5 ${className}`}>
      <Info size={15} strokeWidth={2} aria-hidden="true" className="mt-[3px] shrink-0 text-pn-ink" />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] leading-[1.55] text-[#525252]">{content.text}</p>
        <div className="flex flex-wrap items-center gap-x-4 pb-1">
          <Link href={content.modulesHref} className={LINK}>
            {content.modulesLabel}
          </Link>
          {content.buy && (
            // Checkout route: a plain anchor, never prefetched (CLAUDE.md §44).
            <a href={content.buy.href} rel="nofollow" className={LINK}>
              {content.buy.label}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
