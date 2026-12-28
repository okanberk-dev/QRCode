'use client';

// The finished QR card of the first run: the real print file, ready to download.

import Link from 'next/link';
import { useState } from 'react';
import { QrCode } from 'lucide-react';
import { BUTTON_DARK, BUTTON_LINE, TEXT_LINK } from '@/components/auth/auth-ui';
import type { Locale } from '@/lib/translations';
import Confetti from './Confetti';

export interface CompleteResult {
  business: { id: string; slug: string; name: string; googleLinked: boolean };
  firstQrEmail: 'sent' | 'pending' | 'failed' | 'skipped';
  emailTo: string | null;
}

export default function FirstQr({ isTr, locale, result, onDone }: { isTr: boolean; locale: Locale; result: CompleteResult; onDone: () => void }) {
  const { business, emailTo, firstQrEmail } = result;
  const files = `/api/restaurants/${encodeURIComponent(business.id)}/qr`;
  const [noImage, setNoImage] = useState(false);
  const mailed = !!emailTo && (firstQrEmail === 'sent' || firstQrEmail === 'pending');

  return (
    <div className="mt-10 grid gap-8 sm:grid-cols-2 sm:items-center sm:gap-12">
      <Confetti />
      <div className="rounded-[32px] bg-[#F5F5F3] p-6 sm:p-10">
        <div className="relative mx-auto aspect-[3/4] w-full max-w-[320px]">
          {/* Stands here until the card is drawn, and if it cannot be. */}
          <QrCode size={64} strokeWidth={1.25} className="absolute inset-0 m-auto text-[#BDBDB8]" aria-hidden="true" />
          {!noImage && (
            <img
              src={`${files}?format=png&width=800`}
              alt={isTr ? `${business.name} QR kartı` : `${business.name} QR card`}
              width={800}
              height={1066}
              decoding="async"
              onError={() => setNoImage(true)}
              className="relative block h-auto w-full rounded-[16px]"
            />
          )}
        </div>
      </div>

      <div>
        <p className="text-[16px] leading-[1.65] text-[#404040]">
          {isTr
            ? 'Müşteriniz kodu okutup puan verir. Belirlediğiniz eşik ve üzerindeki puanlarda Google yorum sayfanız açılır; eşiğin altında müşteri önce size yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur.'
            : 'Your customer scans the code and rates. At or above the threshold you set, your Google review page opens; below it, the customer can write to you first and the public review link stays on the same screen.'}
        </p>
        {!business.googleLinked && (
          <p className="mt-4 text-[16px] leading-[1.65] text-[#404040]">
            {isTr ? 'Google yorum sayfanız henüz bağlı değil. ' : 'Your Google review page is not linked yet. '}
            <Link href={`/${locale}/dashboard/platforms?restaurantId=${encodeURIComponent(business.id)}`} className={TEXT_LINK}>
              {isTr ? 'Şimdi bağlayın' : 'Link it now'}
            </Link>
          </p>
        )}

        <div className="mt-7 flex flex-col gap-3 xl:flex-row">
          <a href={`${files}/pdf?locale=${locale}`} download className={BUTTON_LINE}>
            {isTr ? 'PDF indir (A5)' : 'Download PDF (A5)'}
          </a>
          <a href={`${files}?format=png&width=1200`} download className={BUTTON_LINE}>
            {isTr ? 'PNG indir' : 'Download PNG'}
          </a>
        </div>
        {mailed && (
          <p className="mt-3 text-[15px] leading-[1.6] text-[#525252]">
            {firstQrEmail === 'sent'
              ? isTr
                ? `İkisini ${emailTo} adresine de gönderdik.`
                : `We sent both to ${emailTo} as well.`
              : isTr
                ? `İkisi ${emailTo} adresine de gidiyor.`
                : `Both are on their way to ${emailTo} as well.`}
          </p>
        )}

        <button type="button" onClick={onDone} className={`${BUTTON_DARK} mt-8`}>
          {isTr ? 'Paneli aç' : 'Open the panel'}
        </button>
        <p className="mt-3 text-[15px] leading-[1.6] text-[#525252]">
          {isTr
            ? 'Masalar ve şubeler için ayrı kodları panelden toplu oluşturursunuz.'
            : 'In the panel you create separate codes for tables and branches in one go.'}
        </p>
      </div>
    </div>
  );
}
