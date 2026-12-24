'use client';

import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import Link from 'next/link';

/**
 * Quiet segmented switch: a soft track with the chosen part raised in white.
 * For two to five short choices that change what the page shows (period, this
 * business / all businesses, list / calendar). The black pill stays for the one
 * main action. Sections of a page with panels of their own use `Tabs`, which
 * looks the same.
 *
 * Items with an `href` are links (the choice lives in the address), the others
 * are buttons that say `aria-pressed`. Arrow keys move between buttons.
 */
export interface SegmentedItem<T extends string> {
  id: T;
  label: ReactNode;
  /** Small number after the label. */
  count?: number | string | null;
  href?: string;
  /** Spoken instead of the label when that is an icon or a short form. */
  ariaLabel?: string;
  disabled?: boolean;
}

export function Segmented<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  fill = false,
  className = '',
}: {
  items: ReadonlyArray<SegmentedItem<T>>;
  value: T;
  onChange?: (id: T) => void;
  ariaLabel: string;
  /** Equal parts over the whole width on phones. */
  fill?: boolean;
  className?: string;
}) {
  const refs = useRef(new Map<T, HTMLButtonElement | null>());
  const inside = (item: SegmentedItem<T>) => (
    <>
      {item.label}
      {item.count !== undefined && item.count !== null && <span className="pn-tab-count">{item.count}</span>}
    </>
  );
  const track = `pn-seg ${fill ? 'max-sm:flex max-sm:w-full max-sm:[&>*]:flex-1' : ''} ${className}`;

  if (items.some((item) => item.href)) {
    return (
      <nav aria-label={ariaLabel} className={track}>
        {items.map((item) => (
          <Link
            key={item.id}
            href={item.href ?? '#'}
            prefetch={false}
            scroll={false}
            aria-current={item.id === value ? 'page' : undefined}
            aria-label={item.ariaLabel}
            className="pn-seg-item"
          >
            {inside(item)}
          </Link>
        ))}
      </nav>
    );
  }

  const move = (event: KeyboardEvent, index: number) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    for (let i = 1; i <= items.length; i += 1) {
      const next = items[(index + step * i + items.length * i) % items.length];
      if (next.disabled) continue;
      refs.current.get(next.id)?.focus();
      return;
    }
  };

  return (
    <div role="group" aria-label={ariaLabel} className={track}>
      {items.map((item, index) => (
        <button
          key={item.id}
          ref={(el) => {
            refs.current.set(item.id, el);
          }}
          type="button"
          aria-pressed={item.id === value}
          aria-label={item.ariaLabel}
          disabled={item.disabled}
          onClick={() => item.id !== value && onChange?.(item.id)}
          onKeyDown={(event) => move(event, index)}
          className="pn-seg-item"
        >
          {inside(item)}
        </button>
      ))}
    </div>
  );
}

export default Segmented;
