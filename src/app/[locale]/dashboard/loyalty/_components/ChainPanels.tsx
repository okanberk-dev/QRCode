'use client';

// Chain loyalty card (CLAUDE.md §61): one card valid at the owner's other
// businesses. `BranchesCard` (Program tab of the home business) adds and
// removes branches; `JoinChainCard` (a business without a card) joins an
// existing card as a branch instead of starting a new one.
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { loyaltyFetch, loyaltyMessage } from './loyalty-client';

export interface ChainDto {
  homeRestaurantId: string;
  homeName: string;
  isBranch: boolean;
  branches: Array<{ restaurantId: string; name: string }>;
}

export interface ChainOption {
  restaurantId: string;
  programName: string;
  businessName: string;
}

type Candidate = { restaurantId: string; name: string; isActive: boolean };

const CHAIN_MESSAGES: Record<string, { tr: string; en: string }> = {
  HAS_OWN_PROGRAM: { tr: 'Bu işletmenin kendi kartı var; şube yapılamaz.', en: 'This business has its own card; it cannot be a branch.' },
  BRANCH_ELSEWHERE: { tr: 'Bu işletme başka bir kartın şubesi.', en: 'This business is already a branch of another card.' },
  INVALID_BRANCH: { tr: 'Yalnız kendi işletmelerinizi ekleyebilirsiniz.', en: 'You can only add your own businesses.' },
  BRANCH_PROGRAM: { tr: 'Şubeler ana işletmeden yönetilir.', en: 'Branches are managed at the home business.' },
};

function chainMessage(err: unknown, locale: 'tr' | 'en'): string {
  const code = (err as { code?: string })?.code;
  return code && CHAIN_MESSAGES[code] ? CHAIN_MESSAGES[code][locale] : loyaltyMessage(err, locale);
}

export function BranchesCard({
  locale,
  restaurantId,
  homeName,
  canManage,
  onChanged,
}: {
  locale: 'tr' | 'en';
  restaurantId: string;
  homeName: string;
  canManage: boolean;
  onChanged: (chain: ChainDto) => void;
}) {
  const tr = locale === 'tr';
  const api = `/api/restaurants/${restaurantId}/loyalty/branches`;
  const [chain, setChain] = useState<ChainDto | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loyaltyFetch<{ chain: ChainDto; candidates: Candidate[] }>(api)
      .then((r) => {
        if (!alive) return;
        setChain(r.chain);
        setCandidates(r.candidates);
      })
      .catch((err) => alive && setError(chainMessage(err, locale)));
    return () => {
      alive = false;
    };
  }, [api, locale]);

  const run = async (key: string, init: RequestInit, url = api) => {
    setBusy(key);
    setError(null);
    try {
      const r = await loyaltyFetch<{ chain: ChainDto; candidates: Candidate[] }>(url, init);
      setChain(r.chain);
      setCandidates(r.candidates);
      onChanged(r.chain);
    } catch (err) {
      setError(chainMessage(err, locale));
    } finally {
      setBusy(null);
    }
  };

  // One business only, or every other one has its own card: nothing to say.
  if (!error && (!chain || (chain.branches.length === 0 && (candidates.length === 0 || !canManage)))) return null;

  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby="loyalty-branches">
      <h2 id="loyalty-branches" className="pn-card-title text-pn-ink">
        {tr ? 'Şubeler' : 'Branches'}
      </h2>
      <p className="mt-1 max-w-[62ch] text-[14px] leading-[1.55] text-pn-muted">
        {tr ? `Müşteri aynı kartı eklediğiniz işletmelerde de kullanır. Kart ${homeName} işletmesinden yönetilir.` : `Customers use the same card at the businesses you add. The card is managed at ${homeName}.`}
      </p>
      {error && (
        <p role="alert" className="mt-3 text-[14px] text-pn-negative">
          {error}
        </p>
      )}
      {chain && (chain.branches.length > 0 || candidates.length > 0) && (
        <>
          <ul className="pn-list mt-3">
            {chain.branches.map((b) => (
              <li key={b.restaurantId} className="flex items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] text-pn-ink">{b.name}</span>
                  <span className="block text-[13px] text-pn-muted">{tr ? 'Kart burada da geçerli' : 'The card works here too'}</span>
                </span>
                {canManage && (
                  <button
                    type="button"
                    className="bz-btn shrink-0"
                    disabled={busy !== null}
                    aria-busy={busy === `rm-${b.restaurantId}` || undefined}
                    onClick={() => void run(`rm-${b.restaurantId}`, { method: 'DELETE' }, `${api}?restaurantId=${encodeURIComponent(b.restaurantId)}`)}
                    aria-label={tr ? `${b.name} şubesini çıkar` : `Remove ${b.name}`}
                  >
                    {tr ? 'Çıkar' : 'Remove'}
                  </button>
                )}
              </li>
            ))}
            {canManage &&
              candidates.map((c) => (
                <li key={c.restaurantId} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1 truncate text-[15px] text-pn-ink">{c.name}</span>
                  <button
                    type="button"
                    className="bz-btn shrink-0"
                    disabled={busy !== null}
                    aria-busy={busy === `add-${c.restaurantId}` || undefined}
                    onClick={() => void run(`add-${c.restaurantId}`, { method: 'POST', body: JSON.stringify({ restaurantId: c.restaurantId }) })}
                    aria-label={tr ? `${c.name} işletmesini ekle` : `Add ${c.name}`}
                  >
                    {tr ? 'Ekle' : 'Add'}
                  </button>
                </li>
              ))}
          </ul>
          {chain.branches.length > 0 && (
            <p className="mt-3 text-[13px] leading-[1.5] text-pn-muted">
              {tr ? 'Çıkarınca üyeler ve bakiyeleri kalır, o işletmenin kasası bu kartı kullanamaz.' : 'After removing one, members and balances stay; its counter can no longer use this card.'}
            </p>
          )}
        </>
      )}
    </section>
  );
}

export function JoinChainCard({
  locale,
  restaurantId,
  restaurantName,
  options,
  onJoined,
}: {
  locale: 'tr' | 'en';
  restaurantId: string;
  restaurantName: string;
  options: ChainOption[];
  onJoined: () => void;
}) {
  const tr = locale === 'tr';
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const join = async (home: ChainOption) => {
    setBusy(home.restaurantId);
    setError(null);
    try {
      await loyaltyFetch(`/api/restaurants/${home.restaurantId}/loyalty/branches`, {
        method: 'POST',
        body: JSON.stringify({ restaurantId }),
      });
      onJoined();
    } catch (err) {
      setError(chainMessage(err, locale));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="bz-card flex flex-col gap-4 p-5 sm:px-7 md:flex-row md:items-center md:justify-between md:gap-8" aria-labelledby="loyalty-join">
      <div className="min-w-0">
        <h2 id="loyalty-join" className="text-[14px] font-medium leading-[1.4] text-pn-ink">
          {tr ? 'Zaten bir kartınız var' : 'You already have a card'}
        </h2>
        <p className="mt-0.5 text-[14px] leading-[1.5] text-pn-muted">
          {tr ? `Bağlarsanız ${restaurantName} için kurulum gerekmez, müşteri aynı kartı kullanır.` : `Use it at ${restaurantName} too: nothing to set up, customers keep one card.`}
        </p>
        {error && (
          <p role="alert" className="mt-2 text-[14px] text-pn-negative">
            {error}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.restaurantId}
            type="button"
            className="bz-btn"
            disabled={busy !== null}
            aria-busy={busy === o.restaurantId || undefined}
            onClick={() => void join(o)}
          >
            {busy === o.restaurantId && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {tr ? `${o.businessName} kartını kullan` : `Use ${o.businessName}’s card`}
          </button>
        ))}
      </div>
    </section>
  );
}
