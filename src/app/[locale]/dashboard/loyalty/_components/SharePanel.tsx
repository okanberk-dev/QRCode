'use client';

// How customers get the card (§60): the join code, big, to print or to copy.
// The NFC tag is offered only where this device can write one.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Copy, Download, Printer } from 'lucide-react';
import { PulseMenu, PulseMenuItem } from '@/components/ui';
import { WizardDone } from '@/components/ui/WizardSteps';
import NfcDialog from '@/components/panel/nfc/NfcDialog';
import { QrGlyph } from '@/components/panel/qr/QrGlyph';
import { webNfcSupported } from '@/lib/web-nfc';
import { copyText } from '../../surveys/_components/survey-owner-ui';
import { joinAddress, useJoinPoster } from './JoinPoster';
import type { ProgramDto } from './loyalty-client';

interface Props {
  locale: 'tr' | 'en';
  restaurantId: string;
  restaurantName: string;
  program: ProgramDto;
  baseUrl: string;
}

function CopyLink({ url, locale }: { url: string; locale: 'tr' | 'en' }) {
  const tr = locale === 'tr';
  const [state, setState] = useState<'done' | 'failed' | null>(null);
  useEffect(() => {
    if (!state) return;
    const timer = window.setTimeout(() => setState(null), 2_500);
    return () => window.clearTimeout(timer);
  }, [state]);
  return (
    <button type="button" className="bz-btn" onClick={() => void copyText(url).then((ok) => setState(ok ? 'done' : 'failed'))}>
      <Copy size={16} aria-hidden="true" />
      <span aria-live="polite">
        {state === 'done' ? (tr ? 'Bağlantı kopyalandı' : 'Link copied') : state === 'failed' ? (tr ? 'Kopyalanamadı' : 'Could not copy') : tr ? 'Bağlantıyı kopyala' : 'Copy the link'}
      </span>
    </button>
  );
}

const JoinCode = ({ url, locale, className }: { url: string; locale: 'tr' | 'en'; className: string }) => (
  <div className={`rounded-[20px] bg-white p-2 ${className}`}>
    <QrGlyph url={url} label={locale === 'tr' ? 'Katılım kodu' : 'Join code'} className="w-full" />
  </div>
);

export default function SharePanel({ locale, restaurantId, restaurantName, program, baseUrl }: Props) {
  const tr = locale === 'tr';
  const address = joinAddress(baseUrl, program.slug);
  const poster = useJoinPoster({ locale, businessName: restaurantName, program, baseUrl });
  const qr = `/api/restaurants/${restaurantId}/loyalty/qr`;
  const [canWrite, setCanWrite] = useState(false);
  const [writing, setWriting] = useState(false);
  useEffect(() => setCanWrite(webNfcSupported()), []);

  return (
    <div className="space-y-3">
      <section className="bz-card p-5 sm:p-6" aria-labelledby="share-title">
        <div className="grid gap-6 sm:grid-cols-[minmax(0,280px)_minmax(0,1fr)] sm:items-center sm:gap-10">
          <JoinCode url={address.qr} locale={locale} className="mx-auto w-full max-w-[280px]" />
          <div className="min-w-0">
            <h2 id="share-title" className="pn-card-title text-pn-ink">
              {tr ? 'Müşteri okutur, kartı açılır' : 'The customer scans it and has the card'}
            </h2>
            <p className="mt-2 max-w-[52ch] text-[14px] leading-[1.55] text-pn-muted">
              {tr
                ? 'Kasanın yanına koyun, paket poşetine ekleyin ya da bağlantıyı Instagram profilinizde paylaşın.'
                : 'Put it next to the till, add it to takeaway bags or share the link in your Instagram profile.'}
            </p>
            <a
              href={address.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex min-h-[44px] max-w-full items-center break-all text-[14px] text-pn-ink underline underline-offset-4"
            >
              {address.shown}
            </a>
            <div className="mt-3 flex flex-wrap gap-2 max-sm:[&>button]:flex-1 max-sm:[&>button]:basis-full">
              <button type="button" className="bz-btn-primary" disabled={!poster.ready} onClick={poster.print}>
                <Printer size={16} aria-hidden="true" />
                {tr ? 'Yazdır' : 'Print'}
              </button>
              <CopyLink url={address.url} locale={locale} />
              <PulseMenu
                align="start"
                className="min-w-[240px]"
                trigger={
                  <button type="button" className="bz-btn">
                    <Download size={16} aria-hidden="true" />
                    {tr ? 'İndir' : 'Download'}
                  </button>
                }
              >
                <PulseMenuItem href={`${qr}?format=png`}>{tr ? 'Tasarımlı kod, resim (PNG)' : 'Designed code, picture (PNG)'}</PulseMenuItem>
                <PulseMenuItem href={`${qr}?format=svg&style=plain&download=1`}>{tr ? 'Sade kod, büyük baskı (SVG)' : 'Plain code, large prints (SVG)'}</PulseMenuItem>
              </PulseMenu>
            </div>
          </div>
        </div>
      </section>

      {canWrite && (
        <section className="bz-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6" aria-labelledby="share-nfc">
          <div className="min-w-0 flex-1 basis-[260px]">
            <h2 id="share-nfc" className="pn-card-title text-pn-ink">
              {tr ? 'NFC etiketi' : 'NFC tag'}
            </h2>
            <p className="mt-1 max-w-[60ch] text-[14px] leading-[1.55] text-pn-muted">
              {tr
                ? 'Müşteri telefonunu dokundurunca kartı açılır. NTAG213 ya da NTAG215 etiket alın, yazınca kilitleyin.'
                : 'The card opens when the customer taps it. Use an NTAG213 or NTAG215 tag and lock it after writing.'}
            </p>
          </div>
          <button type="button" className="bz-btn" onClick={() => setWriting(true)} disabled={!program.isActive}>
            {tr ? 'Etikete yaz' : 'Write a tag'}
          </button>
        </section>
      )}

      <p className="px-1 text-[13px] leading-[1.55] text-pn-muted">
        {tr
          ? 'Bu kodu yorum kodunuzla aynı karta koymayın: Google, yorum karşılığında ödüle izin vermez.'
          : 'Keep this code apart from your review code: Google does not allow rewards in return for reviews.'}
      </p>
      {poster.sheet}
      {writing && (
        <NfcDialog locale={locale} mode="write" url={`${address.url}?source=nfc`} title={tr ? 'NFC etiketine yaz' : 'Write an NFC tag'} onClose={() => setWriting(false)} />
      )}
    </div>
  );
}

/** Where the setup ends: the card is live and this is its code. */
export function CardLive({ locale, restaurantName, program, baseUrl, actions }: Omit<Props, 'restaurantId'> & { actions: ReactNode }) {
  const tr = locale === 'tr';
  const address = joinAddress(baseUrl, program.slug);
  const poster = useJoinPoster({ locale, businessName: restaurantName, program, baseUrl });
  // Once, when it appears: a screen reader starts at what has just happened.
  const heading = useCallback((el: HTMLHeadingElement | null) => el?.focus({ preventScroll: true }), []);
  return (
    <>
      <WizardDone
        title={tr ? 'Kartınız yayında' : 'Your card is live'}
        description={tr ? 'Bu kodu kasaya koyun. Müşteri telefonuyla okutunca kartı açılır.' : 'Put this code at the counter. The customer scans it and has the card.'}
        headingRef={heading}
        actions={
          <>
            <button type="button" className="bz-btn-primary" disabled={!poster.ready} onClick={poster.print}>
              <Printer size={16} aria-hidden="true" />
              {tr ? 'Yazdır' : 'Print'}
            </button>
            {actions}
          </>
        }
      >
        <JoinCode url={address.qr} locale={locale} className="mx-auto w-full max-w-[260px]" />
        <p className="mt-3 break-all text-[14px] text-pn-muted">{address.shown}</p>
      </WizardDone>
      {poster.sheet}
    </>
  );
}
