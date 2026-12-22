'use client';

import { Printer } from 'lucide-react';

export default function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="bz-btn-primary bz-print-hide inline-flex min-h-[44px] items-center gap-2">
      <Printer size={16} aria-hidden="true" />
      {label}
    </button>
  );
}
