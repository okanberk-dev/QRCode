'use client';

import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * Labels or allergens: folded to one line that names what is chosen, open it
 * is grouped toggle chips. Names are visible text, never `title` only.
 */
export function ChipGroupField<K extends string>({
  legend, groups, labelOf, selected, onChange, disabled, hint, clearLabel,
}: {
  legend: string;
  groups: { label: string; items: K[] }[];
  labelOf: (key: K) => string;
  selected: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  hint?: string;
  clearLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const toggle = (key: string) => onChange(selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key]);
  const chosen = groups
    .flatMap((g) => g.items)
    .filter((key) => selected.includes(key))
    .map(labelOf)
    .join(', ');
  return (
    <div className="border-t border-pn-line pt-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={bodyId}
        className="flex min-h-[52px] w-full items-center justify-between gap-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
      >
        <span className="min-w-0">
          <span className="block text-[14px] text-pn-ink">{legend}</span>
          {chosen && <span className="mt-0.5 block text-[13px] leading-snug text-pn-muted">{chosen}</span>}
        </span>
        <ChevronDown size={18} strokeWidth={1.9} className={`shrink-0 text-pn-muted ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      <fieldset id={bodyId} hidden={!open} disabled={disabled} className="min-w-0 pb-3">
        <legend className="sr-only">{legend}</legend>
        {hint && <p className="mb-3 text-[13px] leading-relaxed text-pn-muted">{hint}</p>}
        <div className="space-y-3">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="mb-1.5 text-[13px] text-pn-muted">{group.label}</p>
              <div className="flex flex-wrap gap-1.5">
                {group.items.map((key) => {
                  const on = selected.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(key)}
                      className={`inline-flex h-11 items-center rounded-full px-4 text-[14px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-2 disabled:opacity-50 pointer-fine:h-9 ${
                        on ? 'bg-pn-accent text-white' : 'bg-pn-canvas text-pn-ink hover:bg-[#EDEDED]'
                      }`}
                    >
                      {labelOf(key)}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        {clearLabel && selected.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="mt-2 min-h-11 text-[14px] text-pn-muted underline underline-offset-4 hover:text-pn-ink"
          >
            {clearLabel}
          </button>
        )}
      </fieldset>
    </div>
  );
}
