// The loyalty card itself (CLAUDE.md §60): one drawing for the panel
// preview, the till, the wallet and the customer's card page, so what the
// owner designs is exactly what the customer sees. No hooks, no fetch. The
// look is inline (no CSS file needed); only the `bzl-*` motion classes come
// from loyalty-motion.css.
import {
  activeRewards,
  cardStatus,
  formatMemberCode,
  nextReward,
  stampCardSize,
  unitLabel,
  type LoyaltyKind,
  type LoyaltyRewardLike,
  type LoyaltyStampShape,
} from '@/lib/loyalty';
import StampGlyph from './StampGlyph';
import { GRAIN_IMAGE, INK, alpha, cardColors } from './portal-colors';

// A hand-pressed stamp is never perfectly straight.
const TILT = [-9, 6, -4, 10, -6, 4, -10, 7, -3, 5];
const FONT = "var(--font-jakarta), var(--font-inter), system-ui, sans-serif";
const CODE_FONT = "var(--font-jetbrains-mono), ui-monospace, SFMono-Regular, Menlo, monospace";

export interface LoyaltyCardFaceProps {
  businessName: string;
  programName: string;
  kind: LoyaltyKind;
  balance: number;
  rewards: LoyaltyRewardLike[];
  accentColor?: string | null;
  /** What a stamp looks like; `logo` needs `logoUrl`. */
  stampShape?: LoyaltyStampShape;
  logoUrl?: string | null;
  /**
   * The card's one sentence: `cardStatus(…).text`. Left out where the member
   * is not known (previews): the balance speaks then.
   */
  status?: string;
  memberName?: string | null;
  code?: string | null;
  tierName?: string | null;
  locale: 'tr' | 'en';
  className?: string;
  /** Stamps from this index on land with the stamp animation (customer card page, §61). */
  highlightFrom?: number | null;
}

/** Columns of the stamp grid: one row up to 5, two rows up to 12, then three. */
function stampColumns(size: number): number {
  if (size <= 5) return size;
  if (size <= 12) return Math.ceil(size / 2);
  return Math.ceil(size / 3);
}

export function LoyaltyCardFace({
  businessName,
  programName,
  kind,
  balance,
  rewards,
  accentColor,
  stampShape = 'tick',
  logoUrl = null,
  status,
  memberName,
  code,
  tierName,
  locale,
  className = '',
  highlightFrom = null,
}: LoyaltyCardFaceProps) {
  const c = cardColors(accentColor);
  const light = c.ink === INK;
  const size = stampCardSize(rewards);
  const filled = Math.min(balance, size);
  const sentence = status ?? cardStatus({ kind, expiryDays: null, rewards }, { balance, lastVisitAt: null }, new Date(0), locale).text;
  const amount =
    kind === 'stamps'
      ? locale === 'tr'
        ? `${filled} / ${size} damga`
        : `${filled} of ${size} stamps`
      : `${balance} ${unitLabel('points', balance, locale)}`;

  return (
    <div
      className={`relative isolate w-full overflow-hidden rounded-[26px] p-5 ${className}`}
      style={{ background: c.background, color: c.ink, fontFamily: FONT }}
      role="img"
      aria-label={`${businessName}, ${programName}: ${amount}. ${sentence}`}
    >
      {/* Paper: a fine grain and a hairline of light around the edge. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit]"
        style={{ backgroundImage: GRAIN_IMAGE, opacity: light ? 0.08 : 0.12, mixBlendMode: 'soft-light' }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit]"
        style={{ boxShadow: `inset 0 0 0 1px ${light ? 'rgba(17,17,16,0.07)' : 'rgba(255,255,255,0.09)'}` }}
      />

      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-medium leading-[1.3]" style={{ color: c.muted }}>
            {businessName}
          </p>
          <p className="mt-0.5 truncate text-[20px] font-semibold leading-[1.25] tracking-[-0.02em]">{programName}</p>
        </div>
        {kind === 'stamps' && (
          <p className="shrink-0 text-[26px] font-semibold leading-none tracking-[-0.04em] tabular-nums">
            {filled}
            <span className="text-[17px] font-medium tracking-[-0.02em]" style={{ color: c.muted }}>
              /{size}
            </span>
          </p>
        )}
      </div>

      {kind === 'stamps' ? (
        <StampGrid
          size={size}
          filled={filled}
          rewardBoxes={new Set(activeRewards(rewards).map((r) => r.cost))}
          shape={stampShape}
          logoUrl={logoUrl}
          colors={c}
          highlightFrom={highlightFrom}
        />
      ) : (
        <Points balance={balance} rewards={rewards} colors={c} locale={locale} bump={highlightFrom !== null} />
      )}

      <div className="mt-5 flex items-end justify-between gap-4">
        <p className="min-w-0 text-[15px] font-semibold leading-[1.3] tracking-[-0.01em]">{sentence}</p>
        {(memberName || tierName || code) && (
          <div className="shrink-0 text-right text-[12.5px] leading-[1.35]" style={{ color: c.muted }}>
            {(memberName || tierName) && (
              <p className="max-w-[130px] truncate font-medium">{[memberName, tierName].filter(Boolean).join(', ')}</p>
            )}
            {code && (
              <p className="font-medium tracking-[0.06em]" style={{ fontFamily: CODE_FONT }}>
                {formatMemberCode(code)}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

type Colors = ReturnType<typeof cardColors>;

function StampGrid({
  size,
  filled,
  rewardBoxes,
  shape,
  logoUrl,
  colors: c,
  highlightFrom,
}: {
  size: number;
  filled: number;
  rewardBoxes: Set<number>;
  shape: LoyaltyStampShape;
  logoUrl: string | null;
  colors: Colors;
  highlightFrom: number | null;
}) {
  const columns = stampColumns(size);
  // Three rows (13 to 30 boxes) get smaller stamps, so the card keeps its shape.
  const glyph = columns > 6 ? 'clamp(12px, 4vw, 18px)' : '27px';
  return (
    <div
      className="mt-5 grid justify-between gap-x-2 gap-y-2.5"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 48px))` }}
      aria-hidden="true"
    >
      {Array.from({ length: size }, (_, i) => {
        const on = i < filled;
        const reward = rewardBoxes.has(i + 1);
        const landing = on && highlightFrom !== null && i >= highlightFrom;
        const drawing = reward ? 'gift' : shape;
        const isLogo = drawing === 'logo' && Boolean(logoUrl);
        return (
          <span
            key={i}
            className={`grid aspect-square place-items-center rounded-full ${landing ? 'bzl-stamp-in' : ''}`}
            style={{
              fontSize: glyph,
              animationDelay: landing ? `${(i - (highlightFrom ?? 0)) * 120}ms` : undefined,
              ...(on
                ? null
                : {
                    border: `1.5px ${reward ? 'dashed' : 'solid'} ${alpha(c.ink, reward ? 0.55 : 0.2)}`,
                    color: alpha(c.ink, reward ? 0.85 : 0.42),
                  }),
            }}
          >
            {on ? (
              <span
                className="grid h-full w-full place-items-center rounded-full"
                style={{
                  transform: `rotate(${TILT[i % TILT.length]}deg)`,
                  background: c.stamp,
                  color: c.onStamp,
                  // The ring a rubber stamp leaves just inside its edge.
                  boxShadow: isLogo ? `0 0 0 2px ${c.stamp}` : `inset 0 0 0 2px ${c.stamp}, inset 0 0 0 3.25px ${alpha(c.onStamp, 0.34)}`,
                }}
              >
                <StampGlyph shape={drawing} logoUrl={logoUrl} inked />
              </span>
            ) : (
              <span className={isLogo ? 'h-full w-full p-1 opacity-30 grayscale' : undefined}>
                <StampGlyph shape={drawing} logoUrl={logoUrl} />
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

function Points({
  balance,
  rewards,
  colors: c,
  locale,
  bump,
}: {
  balance: number;
  rewards: LoyaltyRewardLike[];
  colors: Colors;
  locale: 'tr' | 'en';
  bump: boolean;
}) {
  const next = nextReward(balance, rewards);
  return (
    <div className="mt-5" aria-hidden="true">
      <p className={`origin-left text-[52px] font-semibold leading-none tracking-[-0.05em] tabular-nums ${bump ? 'bzl-pop' : ''}`}>
        {balance.toLocaleString(locale === 'tr' ? 'tr-TR' : 'en-GB')}
        <span className="ml-2 text-[16px] font-medium tracking-[-0.01em]" style={{ color: c.muted }}>
          {unitLabel('points', balance, locale)}
        </span>
      </p>
      <span className="mt-5 block h-2 overflow-hidden rounded-full" style={{ background: alpha(c.ink, 0.2) }}>
        <span
          className="block h-full rounded-full transition-[width] duration-700 motion-reduce:transition-none"
          style={{ width: `${next ? Math.round((balance / next.reward.cost) * 100) : 100}%`, background: c.stamp }}
        />
      </span>
    </div>
  );
}

export default LoyaltyCardFace;
