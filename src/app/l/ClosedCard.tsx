import type { PublicLocale } from './loyalty-public';

/** Instead of a card: it is closed right now, or (`left`) the customer has just deleted it. */
export default function ClosedCard({ locale, left = false }: { locale: PublicLocale; left?: boolean }) {
  const tr = locale === 'tr';
  return (
    <div className="cp-card text-center" role="status">
      <h1 className="text-[18px]">
        {left ? (tr ? 'Kartınız ve bilgileriniz silindi' : 'Your card and your details are deleted') : tr ? 'Bu kart şu an açılmıyor' : 'This card does not open right now'}
      </h1>
      {!left && (
        <p className="cp-quiet mt-1">{tr ? 'İşletme kartı durdurmuş ya da kart silinmiş olabilir. Kasada sorun.' : 'The business may have paused it, or it was deleted. Ask at the counter.'}</p>
      )}
      <a href={tr ? '/hesap' : '/hesap?lang=en'} className="cp-button mt-5" data-kind="quiet">
        {tr ? 'Diğer kartlarım' : 'My other cards'}
      </a>
    </div>
  );
}
