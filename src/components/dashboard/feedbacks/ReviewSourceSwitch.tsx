import { Segmented } from '@/components/ui';

/**
 * Review source switch in the head of the two Yorumlar pages: the feedback the
 * QR codes collect and the business's Google reviews are two views of one
 * page. Each is its own route; the active business travels in
 * `?restaurantId`. Beside the title on every screen: the short names on
 * phones, the full ones from `md`.
 */
export function ReviewSourceSwitch({
  locale,
  active,
  restaurantId,
  className = '',
}: {
  locale: 'tr' | 'en';
  active: 'buaze' | 'google';
  restaurantId?: string | null;
  className?: string;
}) {
  const tr = locale === 'tr';
  const query = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : '';
  const name = (full: string, short: string) => (
    <>
      <span className="max-md:hidden">{full}</span>
      <span className="md:hidden">{short}</span>
    </>
  );
  const qr = tr ? 'QR geri bildirimleri' : 'QR feedback';
  const google = tr ? 'Google yorumları' : 'Google reviews';

  return (
    <Segmented
      ariaLabel={tr ? 'Yorum kaynağı' : 'Review source'}
      value={active}
      className={className}
      items={[
        { id: 'buaze', label: name(qr, 'QR'), ariaLabel: qr, href: `/${locale}/dashboard/feedbacks${query}` },
        { id: 'google', label: name(google, 'Google'), ariaLabel: google, href: `/${locale}/dashboard/google-reviews${query}` },
      ]}
    />
  );
}

export default ReviewSourceSwitch;
