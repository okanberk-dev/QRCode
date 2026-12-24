'use client';

// Denetim sihirbazının son ekranı: denetim yayında, linki ve QR kodu burada.
// Varsayılan sürekli link oluşturma isteğinde açıldı; `useShareLinks` onu okur.

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertBanner } from '@/components/ui';
import { WizardDone } from '@/components/ui/WizardSteps';
import { QrGlyph } from '@/components/panel/qr/QrGlyph';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import type { AuditKind } from '@/lib/audits/kind';
import { buildShareUrl, buildWhatsAppHref, type UiLocale } from './audit-ui';
import { copyToClipboard, downloadLinkQr } from './ShareLinksPanel';
import { useShareLinks } from './useShareLinks';

const TEXT_LINK = 'inline-flex min-h-11 items-center px-2 text-[14px] text-pn-ink underline underline-offset-4';

export default function AuditDone({
  locale,
  restaurantId,
  templateId,
  title,
  kind,
  appUrl,
  detailHref,
}: {
  locale: UiLocale;
  restaurantId: string;
  templateId: string;
  title: string;
  kind: AuditKind;
  appUrl: string;
  detailHref: string;
}) {
  const isTr = locale === 'tr';
  const links = useShareLinks({ restaurantId, templateId, kind, locale, isPublished: true });
  const url = links.defaultLink?.token ? buildShareUrl(appUrl, links.defaultLink.token) : '';
  const [copied, setCopied] = useState(false);
  const [qrFailed, setQrFailed] = useState(false);
  const heading = useRef<HTMLHeadingElement | null>(null);
  const linkInput = useRef<HTMLInputElement>(null);

  // Ekran okuyucu sonucu duyar; odak sihirbazın kaybolan düğmesinde kalmaz.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  async function copy() {
    if ((await copyToClipboard(url, linkInput.current)) !== 'copied') return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <WizardDone
      headingRef={(el) => {
        heading.current = el;
      }}
      title={isTr ? 'Denetim yayında' : 'The audit is live'}
      description={
        isTr
          ? 'Linki açan ya da kodu okutan kişi listeyi telefonundan doldurur, giriş gerekmez.'
          : 'Whoever opens the link or scans the code fills it in on their phone, no login needed.'
      }
      actions={
        <>
          {url && (
            <a href={buildWhatsAppHref(title, url)} target="_blank" rel="noopener noreferrer" className="bz-btn-primary">
              {isTr ? "WhatsApp'ta paylaş" : 'Share on WhatsApp'}
            </a>
          )}
          <Link href={detailHref} className="bz-btn">
            {isTr ? 'Denetimi aç' : 'Open the audit'}
          </Link>
        </>
      }
    >
      {links.error && (
        <AlertBanner kind="danger">
          {links.error}{' '}
          <button type="button" className="font-medium underline underline-offset-2" onClick={() => void links.reload()}>
            {isTr ? 'Yeniden dene' : 'Try again'}
          </button>
        </AlertBanner>
      )}
      {url ? (
        <div className="flex flex-col items-center">
          <span className="overflow-hidden rounded-[20px] border border-pn-line bg-white p-3">
            <QrGlyph url={url} className="w-[172px]" label={isTr ? `${title} QR kodu` : `QR code for ${title}`} />
          </span>
          <p className="mt-4 max-w-full break-words text-[15px] font-medium text-pn-ink">{title}</p>
          <input
            ref={linkInput}
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            aria-label={isTr ? 'Paylaşım linki' : 'Share link'}
            className="mt-1 h-11 w-full max-w-[420px] truncate bg-transparent text-center text-[16px] text-pn-muted outline-none focus:text-pn-ink sm:text-[14px]"
          />
          <div className="flex flex-wrap justify-center gap-x-2">
            <button type="button" className={TEXT_LINK} onClick={() => void copy()}>
              {copied ? (isTr ? 'Link kopyalandı' : 'Link copied') : isTr ? 'Linki kopyala' : 'Copy link'}
            </button>
            <button
              type="button"
              className={TEXT_LINK}
              onClick={() => {
                setQrFailed(false);
                downloadLinkQr(url, title).catch(() => setQrFailed(true));
              }}
            >
              {isTr ? "QR'ı indir" : 'Download QR'}
            </button>
          </div>
          <p role="status" className="sr-only">
            {copied ? (isTr ? 'Link kopyalandı.' : 'Link copied.') : ''}
          </p>
          {qrFailed && (
            <p role="alert" className="text-[13px] text-pn-negative">
              {isTr ? 'QR indirilemedi. Yeniden deneyin.' : 'The QR could not be saved. Try again.'}
            </p>
          )}
        </div>
      ) : (
        !links.error && (
          <div className="flex flex-col items-center" aria-hidden="true">
            <SkBox className="h-[198px] w-[198px] rounded-[20px]" />
            <SkBox className="mt-4 h-5 w-48" />
          </div>
        )
      )}
    </WizardDone>
  );
}
