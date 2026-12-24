// The cards this phone already knows: the card pages leave their address in
// localStorage (`buaze:loyalty-card:<slug>`, src/app/l).
import { CARD_STORAGE_PREFIX } from '@/app/l/loyalty-public';
import type { WalletCard } from '@/lib/loyalty-server';

export function phoneCardTokens(): string[] {
  try {
    return Object.keys(window.localStorage)
      .filter((key) => key.startsWith(CARD_STORAGE_PREFIX))
      .flatMap((key) => /\/k\/([A-Za-z0-9_-]{24,64})/.exec(window.localStorage.getItem(key) ?? '')?.[1] ?? []);
  } catch {
    // Storage blocked: this phone knows no cards.
    return [];
  }
}

export function forgetPhoneCards(tokens: string[]): void {
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (!key.startsWith(CARD_STORAGE_PREFIX)) continue;
      const address = window.localStorage.getItem(key) ?? '';
      if (tokens.some((token) => address.includes(`/k/${token}`))) window.localStorage.removeItem(key);
    }
  } catch {
    /* storage blocked: nothing was kept either */
  }
}

/** One card by its secret link; null when the card was deleted. Throws when it cannot be read now. */
export async function fetchWalletCard(token: string): Promise<WalletCard | null> {
  const res = await fetch(`/api/public/loyalty/card/${token}?wallet=1`, { cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`card ${res.status}`);
  return ((await res.json()) as { card: WalletCard }).card;
}

/** The phone's cards. Deleted ones are forgotten; `complete` is false when one could not be read. */
export async function loadPhoneCards(): Promise<{ cards: WalletCard[]; complete: boolean }> {
  const tokens = phoneCardTokens();
  const read = await Promise.allSettled(tokens.map(fetchWalletCard));
  forgetPhoneCards(tokens.filter((_, i) => read[i].status === 'fulfilled' && !(read[i] as PromiseFulfilledResult<WalletCard | null>).value));
  return {
    cards: read.flatMap((r) => (r.status === 'fulfilled' && r.value ? [r.value] : [])),
    complete: read.every((r) => r.status === 'fulfilled'),
  };
}
