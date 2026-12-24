'use client';

import { useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { PulseMenu, PulseMenuItem } from '@/components/ui';
import {
  DASHBOARD_SCOPES,
  DASHBOARD_SCOPE_TEXT,
  DEFAULT_DASHBOARD_SCOPE,
  type DashboardScope,
} from '@/lib/home-overview';

// Period picker of the owner home (`?scope=`), drawn as the title of the card
// whose numbers it changes. The page is rendered on the server for the chosen
// period, so a choice navigates; the default period keeps the URL clean.

export interface ScopeDropdownProps {
  current: DashboardScope;
  isTr?: boolean;
}

export function ScopeDropdown({ current, isTr = true }: ScopeDropdownProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  const select = (next: DashboardScope) => {
    if (next === current) return;
    const params = new URLSearchParams(searchParams.toString());
    if (next === DEFAULT_DASHBOARD_SCOPE) {
      params.delete('scope');
    } else {
      params.set('scope', next);
    }
    const query = params.toString();
    const href = query ? `${pathname}?${query}` : pathname;
    startTransition(() => {
      router.replace(href, { scroll: false });
    });
  };

  const text = (scope: DashboardScope) => (isTr ? DASHBOARD_SCOPE_TEXT[scope].tr : DASHBOARD_SCOPE_TEXT[scope].en);
  const triggerLabel = text(current);

  return (
    <PulseMenu
      align="start"
      trigger={
        <button
          type="button"
          className={`pn-title-btn ${pending ? 'opacity-60' : ''}`}
          // Accessible name keeps the visible text (WCAG 2.5.3 label-in-name).
          aria-label={`${isTr ? 'Tarih aralığı' : 'Date range'}: ${triggerLabel}`}
          aria-busy={pending || undefined}
        >
          {triggerLabel}
          <ChevronDown size={18} aria-hidden="true" />
        </button>
      }
    >
      {DASHBOARD_SCOPES.map((value) => {
        const isCurrent = value === current;
        return (
          <PulseMenuItem
            key={value}
            onSelect={() => select(value)}
            selected={isCurrent}
          >
            {text(value)}
          </PulseMenuItem>
        );
      })}
    </PulseMenu>
  );
}

export default ScopeDropdown;
