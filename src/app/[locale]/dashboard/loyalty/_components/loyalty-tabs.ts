/** Sections of the loyalty page; `?tab=` opens one of them. */
const TABS = ['counter', 'members', 'program', 'portal', 'share'] as const;
export type LoyaltyTab = (typeof TABS)[number];

export function readLoyaltyTab(value: string | undefined): LoyaltyTab {
  return TABS.find((t) => t === value) ?? 'counter';
}
