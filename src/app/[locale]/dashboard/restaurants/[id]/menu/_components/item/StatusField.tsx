'use client';

import { useRef, type KeyboardEvent } from 'react';
import type { ItemStatus } from '../menu-status';
import { useMenuCopy } from '../kit/useMenuCopy';

const ORDER: ItemStatus[] = ['available', 'soldOut', 'hidden'];

/**
 * The only 3-state availability control (G2): Satışta / Tükendi / Gizli, as a
 * segmented radio group with arrow-key roving; what the chosen state means to
 * customers is written under it. Mapped to flags by `statusPatch`.
 */
export function StatusField({
  value, onChange, disabled, categoryVisible, onShowCategory,
}: {
  value: ItemStatus;
  onChange: (next: ItemStatus) => void;
  disabled?: boolean;
  categoryVisible: boolean;
  onShowCategory?: () => void;
}) {
  const copy = useMenuCopy();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const meta: Record<ItemStatus, { title: string; hint: string }> = {
    available: { title: copy.item.available, hint: copy.item.availableHint },
    soldOut: { title: copy.item.soldOut, hint: copy.item.soldOutHint },
    hidden: { title: copy.item.hidden, hint: copy.item.hiddenHint },
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = (index + delta + ORDER.length) % ORDER.length;
    onChange(ORDER[next]);
    refs.current[next]?.focus();
  };

  return (
    <div>
      <p id="item-status-legend" className="mb-1.5 text-[14px] text-pn-ink">
        {copy.item.statusLegend}
      </p>
      <div role="radiogroup" aria-labelledby="item-status-legend" className="pn-seg !flex w-full max-w-[360px] [&>*]:flex-1">
        {ORDER.map((status, index) => {
          const on = value === status;
          return (
            <button
              key={status}
              ref={(el) => {
                refs.current[index] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              disabled={disabled}
              onClick={() => onChange(status)}
              onKeyDown={(e) => onKeyDown(e, index)}
              className="pn-seg-item"
            >
              {meta[status].title}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-[13px] text-pn-muted">{meta[value].hint}</p>
      {!categoryVisible && (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-pn-muted">
          {copy.item.categoryHiddenNote}
          {onShowCategory && (
            <button type="button" onClick={onShowCategory} className="min-h-11 text-pn-ink underline underline-offset-4 pointer-fine:min-h-0">
              {copy.item.showCategory}
            </button>
          )}
        </p>
      )}
    </div>
  );
}
