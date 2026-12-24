'use client';

import { Printer } from 'lucide-react';
import { PageHeader } from '@/components/ui';
import type { PageTrailItem } from '@/components/panel/pano/PanelBreadcrumb';

/** Title of the branch report; the print dialog can save it as a PDF. */
export function ReportHeader({
  trail,
  title,
  subtitle,
  print,
}: {
  trail: PageTrailItem[];
  title: string;
  subtitle: string;
  /** Label of the print job; null when there is nothing to print. */
  print: string | null;
}) {
  return (
    <PageHeader
      trail={trail}
      title={title}
      subtitle={subtitle}
      className="print:[&_button]:hidden"
      more={print ? [{ id: 'print', label: print, icon: Printer, onSelect: () => window.print() }] : undefined}
    />
  );
}
