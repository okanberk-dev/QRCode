'use client';

import type { MouseEvent } from 'react';
import { usePathname } from 'next/navigation';
import { ArrowRight, ChevronLeft, Folder } from 'lucide-react';
import Link from '@/components/navigation/IntentLink';

/** A parent page in the breadcrumb ("Anketler" → its list). */
export interface PageTrailItem {
  label: string;
  href: string;
}

interface PanelBreadcrumbProps {
  /** Parent pages, outermost first. Never the panel home: it is in the menu. */
  trail: PageTrailItem[];
  /** The page itself (last, unlinked step). */
  current?: string;
  /** Runs before a parent link navigates (unsaved-changes guard). */
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void;
}

/**
 * Where a nested page sits (docs/design/DASHBOARD_DESIGN.md §5.2). Folder
 * steps from sm; phones get one "‹ parent" link with a full touch target.
 * Pages the menu links to directly have no parent and show no breadcrumb:
 * the menu and the title already say where you are.
 */
export function PanelBreadcrumb({ trail, current, onNavigate }: PanelBreadcrumbProps) {
  const pathname = usePathname();
  if (trail.length === 0) return null;
  const parent = trail[trail.length - 1];
  const isEn = pathname?.startsWith('/en/') ?? false;

  return (
    <nav aria-label={isEn ? 'Breadcrumb' : 'Konum'}>
      <Link href={parent.href} onClick={onNavigate} className="pn-crumb-back sm:hidden">
        <ChevronLeft size={18} aria-hidden="true" />
        {parent.label}
      </Link>
      <ol className="pn-crumbs hidden sm:flex">
        {trail.map((step) => (
          <li key={step.href} className="inline-flex min-w-0 items-center gap-2.5">
            <Link href={step.href} onClick={onNavigate} className="pn-crumb">
              <Folder size={16} aria-hidden="true" />
              <span className="truncate">{step.label}</span>
            </Link>
            <ArrowRight size={15} aria-hidden="true" />
          </li>
        ))}
        {current && (
          <li className="pn-crumb min-w-0" aria-current="page">
            <span className="truncate">{current}</span>
          </li>
        )}
      </ol>
    </nav>
  );
}

export default PanelBreadcrumb;
