'use client';

import { useState } from 'react';
import { Loader2, Printer } from 'lucide-react';
import { Modal } from '@/components/ui';
import { copyToClipboard } from '@/lib/clipboard';
import { formatQrRating, qrTotalsText, type QrPerformanceDays, type QrPointRow } from '@/lib/qr-performance';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { QrGlyph } from './QrGlyph';
import type { QrPointItem } from './QrPointsCard';
import { QR_PLATFORM_LABELS, downloadQrPng, printQrPdf, qrCodeName, qrDownloadErrorMessage } from './qr-shared';

/**
 * One QR code, large enough to scan from the screen. Printing and the two
 * downloads stay in reach at the bottom; its numbers for the period picked in
 * the list and the page customers see stand beside it.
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
    [tr ? 'Ortalama puan' : 'Average rating', formatQrRating(stats?.avgRating ?? null, locale)],
    [tr ? 'Açılan yorum sayfası' : 'Review pages opened', String(stats?.redirects ?? 0)],
    [tr ? '1-3 yıldız' : '1-3 stars', String(stats?.lowRatings ?? 0)],
  ];
  const used = !!stats && (stats.scans > 0 || stats.ratings > 0);

  return (
    <Modal
      title={name}
      onClose={onClose}
      size={720}
      footer={
        <div className="flex w-full gap-2 sm:justify-end">
          <button type="button" onClick={() => void run('png')} disabled={busy !== null} aria-busy={busy === 'png' || undefined} aria-label={tr ? 'PNG indir' : 'Download PNG'} className="bz-btn">
            {busy === 'png' && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
            PNG
          </button>
          <button type="button" onClick={() => void run('pdf')} disabled={busy !== null} aria-busy={busy === 'pdf' || undefined} aria-label={tr ? 'PDF indir' : 'Download PDF'} className="bz-btn">
            {busy === 'pdf' && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
            PDF
          </button>
          <button type="button" onClick={onPrint} className="bz-btn-primary max-sm:flex-1">
            <Printer size={16} aria-hidden="true" />
            {tr ? 'Yazdır' : 'Print'}
          </button>
        </div>
      }
    >
      <div className="grid gap-x-8 gap-y-6 md:grid-cols-[248px_minmax(0,1fr)]">
        <div>
          <QrGlyph
            url={item.qrUrl}
            dark={item.darkColor}
            light={item.lightColor}
            label={tr ? `${name} QR kodu` : `${name} QR code`}
            className="mx-auto w-full max-w-[220px] rounded-[16px] ring-1 ring-pn-line md:max-w-none"
          />
          <p className="mt-3 text-center text-[13px] leading-[1.5] text-pn-muted">
            {tr ? 'Telefonunuzla ekrandan okutup deneyebilirsiniz.' : 'Scan it from the screen with your phone to try it.'}
          </p>
        </div>

        <div className="min-w-0">
          {error && (
            <p role="alert" className="mb-4 text-[14px] text-pn-negative">
              {error}
            </p>
          )}
          <h3 className="text-[15px] font-medium text-pn-ink">{tr ? `Son ${days} gün` : `Last ${days} days`}</h3>
          <p className="mt-1 text-[14px] leading-[1.5] text-pn-muted">
            {used && stats ? qrTotalsText(stats, locale) : tr ? 'Bu dönemde okutma yok.' : 'No scans in this period.'}
          </p>
          {used && (
            <dl className="mt-2">
              {lines.map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-3 border-t border-pn-line py-2.5 text-[14px] first:border-t-0">
                  <dt className="min-w-0 text-pn-muted">{label}</dt>
                  <dd className="shrink-0 font-medium text-pn-ink">{value}</dd>
                </div>
              ))}
            </dl>
          )}

          <h3 className="mt-6 text-[15px] font-medium text-pn-ink">{tr ? 'Müşterinin gördüğü sayfa' : 'The page customers see'}</h3>
          <p className="mt-1 text-[14px] leading-[1.5] text-pn-muted">
            {tr
              ? `Yüksek puanda ${platform ?? 'işletmenin varsayılan'} yorum sayfasını önerir.`
              : platform
                ? `After a high rating it suggests the ${platform} review page.`
                : "After a high rating it suggests the business's default review page."}
          </p>
          <p className="mt-2 truncate text-[14px] text-pn-ink" title={item.qrUrl}>
            {item.qrUrl.replace(/^https?:\/\/(www\.)?/, '')}
          </p>
          <div className="-mx-2 flex flex-wrap items-center">
            <button type="button" onClick={() => void copy()} className={TEXT_LINK}>
              <span aria-live="polite">{copied ? (tr ? 'Bağlantı kopyalandı' : 'Link copied') : tr ? 'Bağlantıyı kopyala' : 'Copy link'}</span>
            </button>
            <a href={item.qrUrl} target="_blank" rel="noopener noreferrer" className={TEXT_LINK}>
              {tr ? 'Sayfayı aç' : 'Open the page'}
              <span className="sr-only">{tr ? ' (yeni sekmede)' : ' (new tab)'}</span>
            </a>
          </div>
          {createdText && (
            <p className="mt-2 text-[13px] text-pn-muted">{tr ? `Oluşturuldu: ${createdText}` : `Created: ${createdText}`}</p>
          )}
        </div>
      </div>
    </Modal>
  );
}

const TEXT_LINK =
  'inline-flex min-h-[44px] items-center rounded-full px-2 text-[14px] font-medium text-pn-ink underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-pn-accent';

export default QrDetailDialog;
