import Link from 'next/link';
import QRCode from 'qrcode';
import { qrMatrixPath } from '@/lib/print-kit';

/**
 * Owner home before the first rating: instead of empty charts, the business's
 * own QR code on screen. The owner scans it with their phone, sees the page a
 * customer sees and watches the rating land in the list under the card
 * (the activity feed is live). On a phone nobody can scan their own screen:
 * there the page opens with a button.
 */
export function FirstRunCard({
  businessName,
  qrUrl,
  printHref,
  isTr,
}: {
  businessName: string;
  /** The business's rating page, the same link its printed QR opens. */
  qrUrl: string;
  printHref: string;
  isTr: boolean;
}) {
  const { d, size } = qrMatrixPath(QRCode.create(qrUrl, { errorCorrectionLevel: 'M' }).modules);
  const steps = isTr
    ? [
        'Telefonunuzun kamerasını bu QR koda tutun.',
        'Müşterinizin göreceği sayfa açılır; bir puan verin.',
        'Puanınız birkaç saniye içinde aşağıdaki listeye düşer.',
      ]
    : [
        'Point your phone camera at this QR code.',
        'The page your customers see opens; give it a rating.',
        'Your rating lands in the list below within seconds.',
      ];
  const openPage = (className: string) => (
    <a href={qrUrl} target="_blank" rel="noopener noreferrer" className={className}>
      {isTr ? 'Müşteri sayfasını aç' : 'Open the customer page'}
      <span className="sr-only">{isTr ? '(yeni sekmede)' : '(new tab)'}</span>
    </a>
  );
  const print = (className: string) => (
    <Link href={printHref} className={className}>
      {isTr ? 'Masa kartını yazdır' : 'Print the table card'}
    </Link>
  );
  return (
    <section className="bz-card p-6 sm:p-8" aria-labelledby="home-first-run">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between sm:gap-10">
        <div className="min-w-0 max-w-[520px]">
          <h2
            id="home-first-run"
            className="text-[26px] font-medium leading-[1.15] tracking-[-0.02em] text-pn-ink [text-wrap:balance] sm:text-[32px]"
          >
            {isTr ? 'İlk puanı kendiniz verin' : 'Leave the first rating yourself'}
          </h2>
          <p className="mt-2.5 text-[15px] leading-[1.55] text-pn-muted">
            {isTr
              ? `${businessName} için QR kodunuz hazır. Masaya koymadan önce müşteriniz gibi deneyin.`
              : `The QR code for ${businessName} is ready. Try it as a customer before you put it on a table.`}
          </p>
          <ol className="mt-5 flex flex-col gap-2.5 max-sm:hidden">
            {steps.map((step, i) => (
              <li key={step} className="flex gap-3 text-[15px] leading-[1.5] text-pn-ink">
                <span aria-hidden="true" className="w-3 shrink-0 text-pn-muted">
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-wrap gap-2 max-sm:hidden">
            {print('bz-btn-primary')}
            {openPage('bz-btn')}
          </div>
          <div className="mt-5 flex flex-col gap-2 sm:hidden">
            {openPage('bz-btn-primary')}
            {print('bz-btn')}
          </div>
        </div>
        <svg
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={isTr ? `${businessName} QR kodu` : `QR code of ${businessName}`}
          shapeRendering="crispEdges"
          className="block w-[232px] shrink-0 rounded-[20px] border border-pn-line bg-white max-sm:hidden lg:w-[264px]"
        >
          <path d={d} fill="#111110" />
        </svg>
      </div>
    </section>
  );
}

export default FirstRunCard;
