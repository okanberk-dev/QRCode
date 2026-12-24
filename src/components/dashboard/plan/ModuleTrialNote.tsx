'use client';

import Link from 'next/link';
import type { PlanModuleKey } from '@/lib/plan-modules-catalog';
import { useModuleOverview } from './useModuleOverview';
import { trialNoteContent } from './module-notes';

/**
 * One quiet line at the end of a module page during the 14-day trial (CLAUDE.md §5.2,
 * §15.2): the module is on now and is paid after the trial, with how to keep
 * it (a plan, or a plan plus the module). Links to the module list, which
 * shows the prices. Paying during the trial keeps the module on until the
 * trial ends; the note then says what happens after it. Shows
 * nothing outside the trial, for viewers, while loading or on error
 * (src/components/dashboard/plan/module-notes.ts).
 */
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
    <p role="note" className={`text-[13px] leading-[1.55] text-pn-muted ${className}`}>
      {content.text}{' '}
      <Link
        href={content.modulesHref}
        className="whitespace-nowrap py-3 text-pn-ink underline decoration-pn-line-strong underline-offset-4 hover:decoration-pn-ink"
      >
        {content.modulesLabel}
      </Link>
    </p>
  );
}
