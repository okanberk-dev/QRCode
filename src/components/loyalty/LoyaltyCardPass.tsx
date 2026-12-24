// A loyalty card folded to one strip (about 100 px): the wallet's other
// cards (CLAUDE.md §61). Logo, name, the number that matters, the card's one
// sentence and a thin row of dots, in the business's colour. Spans only, so
// it can stand inside a button.
import {
  nextReward,
  stampCardSize,
  unitLabel,
  type LoyaltyKind,
  type LoyaltyRewardLike,
} from '@/lib/loyalty';
import BusinessMark from './BusinessMark';
import { alpha, cardColors } from './portal-colors';

export default function LoyaltyCardPass({
  businessName,
  logoUrl,
  accentColor,
  kind,
  balance,
  rewards,
  status,
  locale,
}: {
  businessName: string;
  logoUrl: string | null;
  accentColor: string | null;
  kind: LoyaltyKind;
  balance: number;
  rewards: LoyaltyRewardLike[];
  /** `cardStatus(…).text` */
  status: string;
  locale: 'tr' | 'en';
}) {
  const c = cardColors(accentColor);
  const size = stampCardSize(rewards);
  const filled = Math.min(balance, size);
  const next = nextReward(balance, rewards);
  return (
    <span
      className="block w-full overflow-hidden rounded-[24px] p-4 text-left"
      style={{ background: c.background, color: c.ink, boxShadow: `inset 0 0 0 1px ${alpha(c.ink, 0.08)}` }}
    >
      <span className="flex items-center gap-3">
        <BusinessMark name={businessName} logoUrl={logoUrl} accentColor={accentColor} onCard />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold leading-[1.3] tracking-[-0.015em]">{businessName}</span>
          <span className="block truncate text-[13.5px] font-medium leading-[1.35]" style={{ color: c.muted }}>
            {status}
          </span>
        </span>
        <span className="shrink-0 text-[28px] font-semibold leading-none tracking-[-0.045em] tabular-nums">
          {kind === 'stamps' ? filled : balance.toLocaleString(locale === 'tr' ? 'tr-TR' : 'en-GB')}
          <span className="text-[17px] font-medium tracking-[-0.02em]" style={{ color: c.muted }}>
            {kind === 'stamps' ? `/${size}` : ` ${unitLabel('points', balance, locale)}`}
          </span>
        </span>
      </span>
      {kind === 'stamps' ? (
        <span aria-hidden="true" className={`mt-3.5 flex ${size > 12 ? 'gap-[3px]' : 'gap-1.5'}`}>
          {Array.from({ length: size }, (_, i) => (
            <span key={i} className="h-1.5 flex-1 rounded-full" style={{ background: i < filled ? c.stamp : alpha(c.ink, 0.22) }} />
          ))}
        </span>
      ) : (
        <span aria-hidden="true" className="mt-3.5 block h-1.5 overflow-hidden rounded-full" style={{ background: alpha(c.ink, 0.22) }}>
          <span
            className="block h-full rounded-full"
            style={{ width: `${next ? Math.round((balance / next.reward.cost) * 100) : 100}%`, background: c.stamp }}
          />
        </span>
      )}
    </span>
  );
}
