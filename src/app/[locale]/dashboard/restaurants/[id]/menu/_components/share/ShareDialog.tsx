'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertBanner, Modal } from '@/components/ui';
import { copyToClipboard } from '@/lib/clipboard';
import type { MenuCopy } from '../menu-i18n';
import type { RestaurantShape } from '../menu-types';
import { useMenuQr } from './useMenuQr';

/**
 * "Menüyü paylaşın" (spec §7.12): the menu's QR code and address, PNG and
 * print (SVG) downloads, copy and the phone's own share sheet. Also what the
 * owner lands on right after "Yayına al" (`justPublished`). A menu that is not
 * live says so first, with "Yayına al". Viewers may open it and download.
 */
export function ShareDialog({
  restaurantId, restaurant, isTr, copy, canPublish, hasPublishableItems, publishBusy, justPublished = false, analyticsHref,
  onPublish, onClose,
}: {
  restaurantId: string;
  restaurant: RestaurantShape;
  isTr: boolean;
  copy: MenuCopy;
  canPublish: boolean;
  hasPublishableItems: boolean;
  publishBusy: boolean;
  justPublished?: boolean;
  analyticsHref: string;
  onPublish: () => void;
  onClose: () => void;
}) {
  const qr = useMenuQr({ restaurantId, slug: restaurant.slug, isTr });
  const { preview, menuUrl, download, downloading, downloaded, downloadError } = qr;
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => setCanShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function'), []);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);

  const doCopy = async () => {
    if (await copyToClipboard(menuUrl)) setCopied(true);
  };
  const doShare = async () => {
    try {
      await navigator.share({ title: restaurant.name, url: menuUrl });
    } catch {
      /* cancelled (AbortError) or refused: nothing to say */
    }
  };

  const draft = !restaurant.menuPublished;
  const notReady = downloading !== null || preview.state !== 'ready';

  return (
    <Modal
      size={480}
      title={justPublished && !draft ? copy.share.publishedTitle : copy.share.title}
      onClose={onClose}
      footer={
        <div className="flex w-full flex-col-reverse items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
          <button type="button" onClick={() => void download('svg')} disabled={notReady} className="bz-btn">
            {downloaded === 'svg' ? copy.share.downloaded : copy.share.downloadPrint}
          </button>
          <button
            type="button"
            onClick={() => void download('png')}
            disabled={notReady}
            aria-busy={downloading === 'png' || undefined}
            className="bz-btn-primary"
          >
            {downloaded === 'png' ? copy.share.downloaded : copy.share.downloadQr}
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {draft && (
          <AlertBanner kind="warn">
            <span className="block">{copy.share.draftWarning}</span>
            {canPublish && hasPublishableItems && (
              <button
                type="button"
                onClick={onPublish}
                disabled={publishBusy}
                aria-busy={publishBusy || undefined}
                className="bz-btn-primary mt-2.5"
              >
                {copy.share.publish}
              </button>
            )}
            {canPublish && !hasPublishableItems && <span className="mt-1.5 block">{copy.status.publishNeedsItem}</span>}
          </AlertBanner>
        )}
        <div className="flex min-h-[200px] items-center justify-center">
          {preview.state === 'ready' ? (
            <img
              src={preview.imageUrl}
              alt={copy.share.qrAlt}
              width={200}
              height={200}
              className="h-[200px] w-[200px] rounded-[20px] border border-pn-line p-3"
            />
          ) : preview.state === 'error' ? (
            <div className="flex flex-col items-center gap-3 text-center">
              <p role="alert" className="text-[14px] text-pn-negative">
                {preview.message}
              </p>
              <button type="button" onClick={qr.retry} className="bz-btn">
                {copy.share.retry}
              </button>
            </div>
          ) : (
            <div className="h-[200px] w-[200px] rounded-[20px] bg-pn-line" aria-hidden="true" />
          )}
        </div>
        <div>
          <label htmlFor="menu-share-link" className="mb-1.5 block text-[14px] text-pn-ink">
            {copy.share.menuLink}
          </label>
          <div className="flex gap-2">
            <input
              id="menu-share-link"
              readOnly
              value={menuUrl}
              onFocus={(e) => e.currentTarget.select()}
              spellCheck={false}
              className="bz-input h-11 min-w-0 flex-1 truncate"
            />
            <button type="button" onClick={() => void doCopy()} className="bz-btn shrink-0">
              {copied ? copy.share.copied : copy.share.copy}
            </button>
          </div>
          {canShare && (
            <button type="button" onClick={() => void doShare()} className="bz-btn mt-2">
              {copy.share.nativeShare}
            </button>
          )}
          <p role="status" className="sr-only">
            {copied ? copy.share.copied : ''}
          </p>
        </div>
        {downloadError && (
          <AlertBanner kind="danger" onDismiss={qr.dismissDownloadError}>
            {downloadError}
          </AlertBanner>
        )}
        <p className="text-[13px] leading-relaxed text-pn-muted">
          {copy.share.shareTip}{' '}
          <Link href={analyticsHref} className="text-pn-ink underline underline-offset-4">
            {copy.share.openAnalytics}
          </Link>
          {preview.state === 'ready' && preview.adjusted && <span className="mt-1.5 block">{copy.share.qrAdjusted}</span>}
        </p>
      </div>
    </Modal>
  );
}
