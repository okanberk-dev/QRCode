// The drawing inside one stamp of a loyalty card (CLAUDE.md §60), in the
// shape the business chose: solid once it is inked, a faint outline of the
// same drawing before. Sized by its parent (1em), in its colour.
import { Check, Gift, Scissors, Utensils, type LucideIcon } from 'lucide-react';
import type { LoyaltyStampShape } from '@/lib/loyalty';

const LINES: Partial<Record<LoyaltyStampShape | 'gift', LucideIcon>> = { gift: Gift, scissors: Scissors, cutlery: Utensils };

const PETALS = [
  [12, 6.3],
  [17.4, 10.2],
  [15.4, 16.6],
  [8.6, 16.6],
  [6.6, 10.2],
];

/** Closed drawings: filled when inked. */
const SOLIDS: Partial<Record<LoyaltyStampShape, React.ReactNode>> = {
  cup: (
    <>
      <path d="M4.5 9.5h12v4.8a5.2 5.2 0 0 1-5.2 5.2H9.7a5.2 5.2 0 0 1-5.2-5.2z" />
      <path d="M16.6 10.9h1.2a2.9 2.9 0 0 1 0 5.8h-2M8.2 3.6v2.2M12.8 3.6v2.2" fill="none" />
    </>
  ),
  croissant: <path d="M2.0 18.9Q1.1 16.6 1.8 14.0L7.0 16.8Q5.8 17.6 4.7 19.1zM2.4 12.4Q3.9 9.2 7.2 7.7L10.3 15.4Q9.1 15.6 7.7 16.4zM8.9 7.0Q12.0 6.4 15.1 7.0L13.1 15.3Q12.0 14.9 10.9 15.3zM16.8 7.7Q20.1 9.2 21.6 12.4L16.3 16.4Q14.9 15.6 13.7 15.4zM22.2 14.0Q22.9 16.6 22.0 18.9L19.3 19.1Q18.2 17.6 17.0 16.8z" />,
  flower: (
    <>
      {PETALS.map(([cx, cy]) => (
        <circle key={cx} cx={cx} cy={cy} r="2.7" />
      ))}
      <circle cx="12" cy="12" r="1.5" />
    </>
  ),
  paw: (
    <>
      <path d="M12 12.3c2.7 0 5.2 2.8 5.2 5 0 1.6-1.2 2.4-2.6 2.4-1 0-1.7-.5-2.6-.5s-1.6.5-2.6.5c-1.4 0-2.6-.8-2.6-2.4 0-2.2 2.5-5 5.2-5z" />
      <ellipse cx="4.9" cy="11.3" rx="1.3" ry="1.8" transform="rotate(-24 4.9 11.3)" />
      <ellipse cx="9" cy="6.8" rx="1.4" ry="2.1" transform="rotate(-8 9 6.8)" />
      <ellipse cx="15" cy="6.8" rx="1.4" ry="2.1" transform="rotate(8 15 6.8)" />
      <ellipse cx="19.1" cy="11.3" rx="1.3" ry="1.8" transform="rotate(24 19.1 11.3)" />
    </>
  ),
};

export default function StampGlyph({
  shape,
  logoUrl = null,
  inked = false,
}: {
  /** `gift` is the box of a reward, whatever the shape of the others. */
  shape: LoyaltyStampShape | 'gift';
  logoUrl?: string | null;
  inked?: boolean;
}) {
  if (shape === 'logo' && logoUrl) {
    return <img src={logoUrl} alt="" className="h-full w-full rounded-full object-cover" decoding="async" />;
  }
  const Lines = LINES[shape];
  if (Lines) return <Lines width="1em" height="1em" strokeWidth={inked ? 2.3 : 1.6} aria-hidden="true" />;
  const solid = shape === 'gift' ? undefined : SOLIDS[shape];
  // The tick, also for `logo` once the business has taken its logo away.
  if (!solid) return <Check width="1em" height="1em" strokeWidth={inked ? 3.2 : 1.8} aria-hidden="true" />;
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill={inked ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={inked ? 1.7 : 1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {solid}
    </svg>
  );
}
