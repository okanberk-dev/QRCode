import type { LucideIcon } from 'lucide-react';

/** One page of a panel menu, `active` already resolved by the shell. */
export interface PanoNavLink {
  href: string;
  label: string;
  icon?: LucideIcon;
  active: boolean;
  /** Small count at the end of the row ("12", "9+"). */
  badge?: string;
  /** What the count means, for screen readers. */
  badgeLabel?: string;
}
