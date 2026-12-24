import Link from 'next/link';

/**
 * Owner home of an account without a business: everything here belongs to one,
 * so there is one thing to do. A team member cannot add a business and is told
 * whom to ask instead.
 */
export function WelcomeCard({ addHref, isTr }: { addHref?: string; isTr: boolean }) {
  return (
    <section className="bz-card p-6 sm:p-8" aria-labelledby="home-welcome">
      <h2 id="home-welcome" className="text-[26px] font-medium leading-[1.15] tracking-[-0.02em] text-pn-ink [text-wrap:balance] sm:text-[32px]">
        {addHref
          ? isTr
            ? 'İşletmenizi ekleyin'
            : 'Add your business'
          : isTr
            ? 'Size henüz bir işletme atanmadı'
            : 'No business has been assigned to you yet'}
      </h2>
      <p className="mt-2.5 max-w-[52ch] text-[15px] leading-[1.55] text-pn-muted">
        {addHref
          ? isTr
            ? 'Adını Google’da aratmanız yeter; adresi ve yorum bağlantısı kendiliğinden gelir, QR kodunuz hemen hazır olur.'
            : 'Search its name on Google: the address and the review link come by themselves and your QR code is ready at once.'
          : isTr
            ? 'Hangi işletmede çalıştığınızı işletme sahibi seçer. Erişim için ondan sizi eklemesini isteyin.'
            : 'The owner chooses the businesses you work in. Ask them to add you.'}
      </p>
      {addHref && (
        <Link href={addHref} className="bz-btn-primary mt-6 max-sm:w-full">
          {isTr ? 'İşletme ekle' : 'Add business'}
        </Link>
      )}
    </section>
  );
}

export default WelcomeCard;
