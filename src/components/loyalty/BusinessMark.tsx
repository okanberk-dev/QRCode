// A business's logo, or its first letter on its own colour, as a small tile
// (loyalty card, wallet, counter pass).
import { cardColors } from './portal-colors';

export default function BusinessMark({
  name,
  logoUrl,
  accentColor,
  size = 44,
  onCard = false,
}: {
  name: string;
  logoUrl: string | null;
  accentColor: string | null;
  size?: number;
  /** It stands on a card in the business's own colour. */
  onCard?: boolean;
}) {
  const box = { width: size, height: size, borderRadius: Math.round(size * 0.3) };
  if (logoUrl) {
    return <img src={logoUrl} alt="" width={size} height={size} className="shrink-0 bg-white object-cover" style={box} decoding="async" />;
  }
  const c = cardColors(accentColor);
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center font-semibold leading-none"
      style={{ ...box, ...(onCard ? { background: c.stamp, color: c.onStamp } : { background: c.background, color: c.ink }), fontSize: Math.round(size * 0.44) }}
    >
      {name.trim().charAt(0).toLocaleUpperCase('tr-TR')}
    </span>
  );
}
