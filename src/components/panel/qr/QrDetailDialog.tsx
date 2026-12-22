'use client';

import { useState } from 'react';
import { Check, Copy, ExternalLink, FileImage, FileText, Loader2, Printer } from 'lucide-react';
import { Modal } from '@/components/ui';
import { copyToClipboard } from '@/lib/clipboard';
import { formatQrPercent, formatQrRating, type QrPerformanceDays, type QrPointRow } from '@/lib/qr-performance';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { QrGlyph } from './QrGlyph';
import type { QrPointItem } from './QrPointsCard';
import { QR_PLATFORM_LABELS, downloadQrPng, printQrPdf, qrCodeName, qrDownloadErrorMessage } from './qr-shared';

/**
 * One QR code, large enough to scan from the screen, with everything the
 * owner can do with it: print the kit, download, copy the link, see the page
 * customers see. Its numbers for the period picked in the list sit beside it.
 */
export function QrDetailDialog({
  item,
  stats,
  days,
  businessName,
  locale,
  onClose,
  onPrint,
}: {
  item: QrPointItem;
  stats: QrPointRow | null;
  days: QrPerformanceDays;
  businessName: string;
  locale: 'tr' | 'en';
  onClose: () => void;
  onPrint: () => void;
}) {
  const tr = locale === 'tr';
  const name = qrCodeName(item, locale);
  const fileName = `${businessName} - ${name}`;
  const [busy, setBusy] = useState<'png' | 'pdf' | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (kind: 'png' | 'pdf') => {
    if (busy) return;
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'png') await downloadQrPng(item, fileName);
      else await printQrPdf(item, fileName, locale);
    } catch (err) {
      setError(qrDownloadErrorMessage(err, tr));
    } finally {
      setBusy(null);
    }
  };

  const copy = async () => {
    if (await copyToClipboard(item.qrUrl)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      setError(tr ? 'Bağlantı kopyalanamadı. Elle seçip kopyalayın.' : 'The link could not be copied. Select and copy it by hand.');
    }
  };

  const created = new Date(item.createdAt);
  const createdText = Number.isNaN(created.getTime())
    ? null
    : created.toLocaleDateString(tr ? 'tr-TR' : 'en-US', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: resolveDisplayTimeZone(),
      });
  const platform = item.platform ? QR_PLATFORM_LABELS[item.platform] ?? item.platform : null;
  const lines: Array<[string, string]> = [
    [tr ? 'Okutma' : 'Scans', String(stats?.scans ?? 0)],
    [tr ? 'Puan' : 'Ratings', String(stats?.ratings ?? 0)],
    [tr ? 'Puan verme oranı' : 'Rating rate', formatQrPercent(stats?.conversion ?? null, locale)],
    [tr ? 'Ortalama puan' : 'Average rating', formatQrRating(stats?.avgRating ?? null, locale)],
    [tr ? 'Açılan yorum sayfası' : 'Review pages opened', String(stats?.redirects ?? 0)],
    [tr ? '1-3 yıldız' : '1-3 stars', String(stats?.lowRatings ?? 0)],
  ];

  return (
    <Modal title={name} onClose={onClose} size={760}>
      <div className="grid gap-6 md:grid-cols-[264px_minmax(0,1fr)]">
        <div>
          <div className="mx-auto max-w-[264px] rounded-[24px] bg-pn-canvas p-4 max-sm:bg-[#F6F6F6]">
            <QrGlyph
              url={item.qrUrl}
              dark={item.darkColor}
              light={item.lightColor}
              label={tr ? `${name} QR kodu` : `${name} QR code`}
              className="w-full rounded-[14px]"
            />
          </div>
          <p className="mt-3 text-center text-[13px] leading-[1.5] text-[#737373]">
            {tr ? 'Telefonunuzla ekrandan okutup deneyebilirsiniz.' : 'Scan it from the screen with your phone to try it.'}
            {createdText && <span className="block">{tr ? `Oluşturuldu: ${createdText}` : `Created: ${createdText}`}</span>}
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-[14px] leading-[1.55] text-[#525252]">
            {platform
              ? tr
                ? `Yüksek puanda ${platform} yorum sayfasını önerir.`
                : `After a high rating it suggests the ${platform} review page.`
              : tr
                ? 'Yüksek puanda işletmenin varsayılan yorum sayfasını önerir.'
                : "After a high rating it suggests the business's default review page."}
          </p>

          <h3 className="mt-5 text-[13px] font-normal text-[#737373]">{tr ? `Son ${days} gün` : `Last ${days} days`}</h3>
          <dl className="mt-1.5 grid grid-cols-2 gap-x-6">
            {lines.map(([label, value], i) => (
              <div key={label} className={`flex items-baseline justify-between gap-3 py-2 text-[14px] ${i > 1 ? 'border-t border-pn-line' : ''}`}>
                <dt className="min-w-0 text-[#525252]">{label}</dt>
                <dd className="shrink-0 font-medium text-pn-ink">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-5 flex items-center gap-2 rounded-[16px] bg-pn-canvas py-1.5 pl-4 pr-1.5 max-sm:bg-[#F6F6F6]">
            <span className="min-w-0 flex-1 truncate text-[13px] text-[#525252]" title={item.qrUrl}>
              {item.qrUrl.replace(/^https?:\/\/(www\.)?/, '')}
            </span>
            <button type="button" onClick={() => void copy()} className="bz-btn bz-btn-sm !bg-white max-sm:min-h-[44px]">
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              <span aria-live="polite">{copied ? (tr ? 'Kopyalandı' : 'Copied') : tr ? 'Kopyala' : 'Copy'}</span>
            </button>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" onClick={onPrint} className="bz-btn-primary max-sm:w-full">
              <Printer size={16} aria-hidden="true" />
              {tr ? 'Masa kartı ve çıkartma' : 'Table cards and stickers'}
            </button>
            <button type="button" onClick={() => void run('png')} disabled={busy !== null} className="bz-btn max-sm:flex-1">
              {busy === 'png' ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <FileImage size={15} aria-hidden="true" />}
              PNG
            </button>
            <button type="button" onClick={() => void run('pdf')} disabled={busy !== null} className="bz-btn max-sm:flex-1">
              {busy === 'pdf' ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <FileText size={15} aria-hidden="true" />}
              PDF
            </button>
            <a href={item.qrUrl} target="_blank" rel="noopener noreferrer" className="bz-btn max-sm:w-full">
              {tr ? 'Müşteri sayfasını aç' : 'Open the customer page'}
              <ExternalLink size={14} aria-hidden="true" />
              <span className="sr-only">{tr ? '(yeni sekmede)' : '(new tab)'}</span>
            </a>
          </div>
          {error && (
            <p role="alert" className="mt-3 text-[14px] text-[#B42318]">
              {error}
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}

export default QrDetailDialog;
