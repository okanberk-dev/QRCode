import { QrCode } from 'lucide-react';
import { normalizeQrLabel, qrPointLabel } from '@/lib/qr-performance';

/**
 * The QR point a review came from, in the owner's words: "Masa 4", "Kasa".
 *
 * Not the row's platform: for private feedback that is only the review page
 * the customer would have been offered, so "Google" next to it read like a
 * Google review. A customer who was sent on carries the redirect badge, which
 * names the platform. Reviews from the business link have no point.
 */
export function feedbackOriginText(tableNumber: string | null | undefined, isTr: boolean): string | null {
  const label = normalizeQrLabel(tableNumber);
  return label ? qrPointLabel(label, isTr ? 'tr' : 'en') : null;
}

export function FeedbackOrigin({
  tableNumber,
  isTr,
  iconSize = 14,
  className = '',
}: {
  /** QR label ("4", "Kasa"); feedback from the business link has none. */
  tableNumber?: string | null;
  isTr: boolean;
  iconSize?: number;
  className?: string;
}) {
  const text = feedbackOriginText(tableNumber, isTr);
  if (!text) return null;
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 ${className}`}>
      <QrCode size={iconSize} className="shrink-0" aria-hidden="true" />
      <span className="truncate">{text}</span>
    </span>
  );
}

export default FeedbackOrigin;
