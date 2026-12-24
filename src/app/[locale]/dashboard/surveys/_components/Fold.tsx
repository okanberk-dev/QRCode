import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

/** One setting in a `pn-list`: its name and what it is set to; it opens to change it. */
export default function Fold({ id, label, value, children }: { id?: string; label: string; value: ReactNode; children: ReactNode }) {
  return (
    <li>
      <details id={id} className="group">
        <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-3 rounded-[12px] py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent [&::-webkit-details-marker]:hidden">
          <span className="shrink-0 text-[15px] text-pn-ink">{label}</span>
          <span className="min-w-0 flex-1 truncate text-right text-[14px] text-pn-muted group-open:invisible">{value}</span>
          <ChevronDown size={17} aria-hidden="true" className="shrink-0 text-pn-muted transition-transform duration-150 group-open:rotate-180" />
        </summary>
        <div className="pb-5 pt-1">{children}</div>
      </details>
    </li>
  );
}
