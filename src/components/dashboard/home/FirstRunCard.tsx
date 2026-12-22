import Link from 'next/link';
import { ExternalLink, Printer } from 'lucide-react';
import QRCode from 'qrcode';
import { qrMatrixPath } from '@/lib/print-kit';

/**
 * Owner home before the first rating: instead of empty charts, the business's
 * own QR code on screen. The owner scans it with their phone, sees the page a
 * customer sees and watches the rating land in the list under the card
 * (the activity feed is live).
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
  return (
    <section className="bz-card overflow-hidden p-5 sm:p-6 lg:p-8" aria-labelledby="home-first-run">
      <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between md:gap-10">
        <div className="min-w-0 max-w-[520px]">
          <h2 id="home-first-run" className="text-[26px] font-medium leading-[1.15] text-pn-ink sm:text-[32px]">
            {isTr ? 'İlk puanı kendiniz verin' : 'Leave the first rating yourself'}
          </h2>
          <p className="mt-2.5 text-[15px] leading-[1.55] text-[#525252]">
            {isTr
              ? `${businessName} için QR kodunuz hazır. Masaya koymadan önce müşteriniz gibi deneyin.`
              : `The QR code for ${businessName} is ready. Try it as a customer before you put it on a table.`}
          </p>
          <ol className="mt-5 flex flex-col gap-3">
            {steps.map((step, i) => (
              <li key={step} className="flex items-start gap-3 text-[15px] leading-[1.5] text-pn-ink">
                <span aria-hidden="true" className="mt-px inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pn-accent text-[13px] font-medium text-white">
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href={printHref} className="bz-btn-primary">
              <Printer size={16} aria-hidden="true" />
              {isTr ? 'Masa kartını yazdır' : 'Print the table card'}
            </Link>
            <a href={qrUrl} target="_blank" rel="noopener noreferrer" className="bz-btn">
              {isTr ? 'Sayfayı burada aç' : 'Open the page here'}
              <ExternalLink size={15} aria-hidden="true" />
              <span className="sr-only">{isTr ? '(yeni sekmede)' : '(new tab)'}</span>
            </a>
          </div>
        </div>
        <div className="mx-auto w-full max-w-[264px] shrink-0 rounded-[24px] bg-pn-olive p-5 md:mx-0">
          <svg
            viewBox={`0 0 ${size} ${size}`}
            role="img"
            aria-label={isTr ? `${businessName} QR kodu` : `QR code of ${businessName}`}
            shapeRendering="crispEdges"
            className="block w-full rounded-[14px] bg-white"
          >
            <path d={d} fill="#111110" />
          </svg>
          <p className="mt-3 text-center text-[14px] font-medium text-pn-ink">
            {isTr ? 'Kamerayla okutun' : 'Scan with your camera'}
          </p>
        </div>
      </div>
    </section>
  );
}

export default FirstRunCard;
