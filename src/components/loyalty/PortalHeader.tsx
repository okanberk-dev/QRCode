// The full branded header of a business's customer page (CLAUDE.md §61):
// cover, logo, name, one line. Shown on the first visit only; a customer who
// comes back gets a slim row (BusinessRow) and the card. No hooks.
import type { LoyaltyStampShape } from '@/lib/loyalty';
import type { LoyaltyPortal } from '@/lib/loyalty-portal';
import BusinessMark from './BusinessMark';
import StampGlyph from './StampGlyph';

export default function PortalHeader({
  portal,
  businessName,
  programName,
  accentColor,
  stampShape,
  preview = false,
}: {
  portal: LoyaltyPortal;
  businessName: string;
  /** Said under the name when the business wrote no line of its own. */
  programName: string;
  accentColor: string | null;
  stampShape: LoyaltyStampShape;
  /** Inside the owner's phone frame: always the look of a phone. */
  preview?: boolean;
}) {
  // A huge tick says nothing; the gift does.
  const drawing = stampShape === 'logo' || stampShape === 'tick' ? 'gift' : stampShape;
  return (
    <header>
      <div
        className={`relative mx-auto h-[156px] w-full overflow-hidden ${preview ? '' : 'min-[560px]:mt-6 min-[560px]:h-[200px] min-[560px]:max-w-[480px] min-[560px]:rounded-[28px]'}`}
        style={{ background: 'var(--p-band)', color: 'var(--p-on-band)' }}
      >
        {portal.coverUrl ? (
          <img src={portal.coverUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          // The business's own stamp, large and faint, instead of a picture.
          <span aria-hidden="true" className="opacity-[0.13]">
            <span className="absolute -right-6 -top-9 rotate-12 text-[168px] leading-none">
              <StampGlyph shape={drawing} />
            </span>
            <span className="absolute -bottom-14 -left-7 -rotate-[14deg] text-[132px] leading-none">
              <StampGlyph shape={drawing} />
            </span>
          </span>
        )}
      </div>
      <div className="cp-column flex flex-col items-center text-center">
        <span className="relative -mt-[42px] bg-[var(--cp-canvas)] p-[5px]" style={{ borderRadius: 29 }}>
          <BusinessMark name={businessName} logoUrl={portal.logoUrl} accentColor={accentColor} size={76} />
        </span>
        <h1 className="mt-2 max-w-full text-[28px] leading-[1.15] [overflow-wrap:anywhere]">{businessName}</h1>
        <p className="cp-quiet mt-1 max-w-[36ch] text-balance">{portal.headline ?? programName}</p>
      </div>
    </header>
  );
}
