'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MoreHorizontal, type LucideIcon } from 'lucide-react';
import { PulseMenu, PulseMenuItem } from './PulseMenu';

export interface HeaderMoreItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  /** A page or a file; without it the item is a button. */
  href?: string;
  onSelect?: () => void;
  disabled?: boolean;
  /** Something is running: the button keeps its label and cannot be pressed. */
  busy?: boolean;
  danger?: boolean;
}

/** Up to this many secondary jobs stand as buttons on a wide screen. */
const AS_BUTTONS = 2;

/**
 * Secondary jobs of a page: quiet buttons on a wide screen, one "…" button on
 * a phone (three or more: the button everywhere), so the title line keeps room
 * for the main action.
 */
export function HeaderMore({ items, label }: { items: HeaderMoreItem[]; label?: string }) {
  const asButtons = items.length <= AS_BUTTONS;
  const english = usePathname()?.startsWith('/en') ?? false;
  const name = label ?? (english ? 'More' : 'Diğer');
  return (
    <>
      {asButtons &&
        items.map((item) => {
          const Icon = item.icon;
          const inside = (
            <>
              {Icon && <Icon size={16} aria-hidden="true" />}
              {item.label}
            </>
          );
          if (item.href?.startsWith('/api/')) {
            return (
              <a key={item.id} href={item.href} className="bz-btn max-md:hidden">
                {inside}
              </a>
            );
          }
          return item.href ? (
            <Link key={item.id} href={item.href} prefetch={false} className="bz-btn max-md:hidden">
              {inside}
            </Link>
          ) : (
            <button
              key={item.id}
              type="button"
              onClick={item.onSelect}
              disabled={item.disabled || item.busy}
              aria-busy={item.busy || undefined}
              className="bz-btn max-md:hidden"
            >
              {inside}
            </button>
          );
        })}
      <PulseMenu
        trigger={
          <button type="button" className={`pn-icon-btn !h-11 !w-11 shrink-0 ${asButtons ? 'md:hidden' : ''}`} aria-label={name}>
            <MoreHorizontal size={19} aria-hidden="true" />
          </button>
        }
      >
        {items.map((item) => (
          <PulseMenuItem
            key={item.id}
            href={item.href}
            onSelect={item.onSelect}
            disabled={item.disabled || item.busy}
            danger={item.danger}
          >
            {item.label}
          </PulseMenuItem>
        ))}
      </PulseMenu>
    </>
  );
}

export default HeaderMore;
