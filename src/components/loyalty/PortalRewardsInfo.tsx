// "How it works" of a loyalty card (CLAUDE.md §61): how the card fills, what
// it gives, the rules. Open on the join page, in a sheet on the card page
// (there the rewards already stand on the page). No hooks.
import { Cake, Crown, Gift, Store } from 'lucide-react';
import { unitLabel, type LoyaltyKind, type LoyaltyTier } from '@/lib/loyalty';
import { Row } from './customer/pieces';

export default function PortalRewardsInfo({
  locale,
  kind,
  earnLine,
  rewards = [],
  birthdayReward,
  tiers,
  terms,
  branchNames = [],
  validUntil,
}: {
  locale: 'tr' | 'en';
  kind: LoyaltyKind;
  earnLine: string;
  rewards?: Array<{ title: string; cost: number }>;
  birthdayReward: string | null;
  tiers: LoyaltyTier[];
  terms: string | null;
  /** Chain card (§61): the other businesses where it is valid. */
  branchNames?: string[];
  /** The day this customer's balance lapses, written out. */
  validUntil?: string | null;
}) {
  const tr = locale === 'tr';
  const hasRows = rewards.length > 0 || birthdayReward || tiers.length > 0 || branchNames.length > 0;
  return (
    <div className="grid grid-cols-1 gap-3">
      <p className="text-[16px] leading-[1.5]">{earnLine}</p>
      {hasRows && (
        <div className="cp-rows">
          {rewards.map((r) => (
            <Row key={`${r.cost}-${r.title}`} icon={Gift} label={r.title} value={`${r.cost} ${unitLabel(kind, r.cost, locale)}`} />
          ))}
          {birthdayReward && <Row icon={Cake} label={tr ? 'Doğum günü hediyesi' : 'Birthday gift'} value={<Whole>{birthdayReward}</Whole>} />}
          {tiers.map((tier) => (
            <Row
              key={tier.name}
              icon={Crown}
              label={tier.name}
              value={<Whole>{[tr ? `${tier.minVisits}. ziyaretten sonra` : `From visit ${tier.minVisits}`, tier.perk].filter(Boolean).join(': ')}</Whole>}
            />
          ))}
          {branchNames.length > 0 && <Row icon={Store} label={tr ? 'Geçerli olduğu diğer şubeler' : 'Also valid at'} value={<Whole>{branchNames.join(', ')}</Whole>} />}
        </div>
      )}
      <div className="cp-quiet space-y-2">
        {validUntil && (
          <p>
            {tr
              ? `${kind === 'stamps' ? 'Damgalarınız' : 'Puanlarınız'} ${validUntil} gününe kadar geçerli. Her ziyaret süreyi yeniler.`
              : `Your ${unitLabel(kind, 2, 'en')} are valid until ${validUntil}. Every visit extends it.`}
          </p>
        )}
        <p>
          {tr
            ? 'Kart yalnız ziyaret ve alışverişle dolar. Yorum ya da puan karşılığında damga verilmez.'
            : 'The card fills with visits and purchases only, never for a review or a rating.'}
        </p>
        {terms && <p className="whitespace-pre-line">{terms}</p>}
      </div>
    </div>
  );
}

/** The rules are read in full: a row's second line would otherwise be cut. */
function Whole({ children }: { children: string }) {
  return <span className="whitespace-normal">{children}</span>;
}
