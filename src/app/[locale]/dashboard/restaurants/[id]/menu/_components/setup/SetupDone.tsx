'use client';

import { useEffect, useRef } from 'react';
import { AlertBanner } from '@/components/ui';
import { WizardDone } from '@/components/ui/WizardSteps';
import { useMenuCopy } from '../kit/useMenuCopy';
import { useMenuQr } from '../share/useMenuQr';

/**
 * The end of the setup: the menu exists. Before it is live the one thing left
 * is "Yayına al"; after that the QR code, its download and the menu itself.
 * A menu without items goes on to the studio to add them.
 */
export function SetupDone({
  restaurantId, slug, isTr, added, published, canPublish, publishBusy, onPublish, onClose,
}: {
  restaurantId: string;
  slug: string;
  isTr: boolean;
  added: { categories: number; items: number };
  published: boolean;
  canPublish: boolean;
  publishBusy: boolean;
  onPublish: () => void;
  /** To the studio. */
  onClose: () => void;
}) {
  const copy = useMenuCopy();
  const s = copy.setup;
  const qr = useMenuQr({ restaurantId, slug, isTr, active: published });
  const heading = useRef<HTMLHeadingElement | null>(null);
  // Screen readers hear the result; focus does not stay on a button that is gone.
  useEffect(() => heading.current?.focus({ preventScroll: true }), [published]);

  const edit = (primary: boolean) => (
    <button type="button" onClick={onClose} className={primary ? 'bz-btn-primary' : 'bz-btn'}>
      {canPublish ? s.editItems : copy.header.addItem}
    </button>
  );

  return (
    <div className="min-w-0">
      <WizardDone
        headingRef={(el) => {
          heading.current = el;
        }}
        title={published ? copy.share.publishedTitle : s.doneTitle}
        description={
          published
            ? s.doneLiveBody
            : `${copy.fmt.setup.added(added.categories, added.items)} ${canPublish ? s.doneBody : s.doneNoItems}`
        }
        actions={
          published ? (
            <>
              <a href={`/menu/${slug}`} target="_blank" rel="noopener noreferrer" className="bz-btn-primary">
                {s.seeMenu}
              </a>
              {edit(false)}
            </>
          ) : canPublish ? (
            <>
              <button
                type="button"
                onClick={onPublish}
                disabled={publishBusy}
                aria-busy={publishBusy || undefined}
                className="bz-btn-primary"
              >
                {copy.status.publish}
              </button>
              {edit(false)}
            </>
          ) : (
            edit(true)
          )
        }
      >
        {published && (
          <div className="flex flex-col items-center">
            {qr.preview.state === 'ready' ? (
              <img
                src={qr.preview.imageUrl}
                alt={copy.share.qrAlt}
                width={200}
                height={200}
                className="h-[200px] w-[200px] rounded-[20px] border border-pn-line bg-white p-3"
              />
            ) : qr.preview.state === 'error' ? (
              <AlertBanner kind="danger">
                {qr.preview.message}{' '}
                <button type="button" onClick={qr.retry} className="underline underline-offset-2">
                  {copy.share.retry}
                </button>
              </AlertBanner>
            ) : (
              <span className="h-[200px] w-[200px] rounded-[20px] bg-pn-line" aria-hidden="true" />
            )}
            <button
              type="button"
              onClick={() => void qr.download('png')}
              disabled={qr.preview.state !== 'ready' || qr.downloading !== null}
              aria-busy={qr.downloading === 'png' || undefined}
              className="mt-2 inline-flex min-h-11 items-center px-2 text-[14px] text-pn-ink underline underline-offset-4 disabled:opacity-50"
            >
              {qr.downloaded === 'png' ? copy.share.downloaded : copy.share.downloadQr}
            </button>
            {qr.downloadError && (
              <p role="alert" className="text-[13px] text-pn-negative">
                {qr.downloadError}
              </p>
            )}
          </div>
        )}
      </WizardDone>
    </div>
  );
}
