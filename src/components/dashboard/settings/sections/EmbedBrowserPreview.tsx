'use client';

import { useState } from 'react';
import { Segmented } from '@/components/ui/Segmented';

interface Props {
  /** İşletme slug — `/embed/<slug>` URL'si oluşturmak için. */
  slug: string;
  /** Mock parent domain — restaurant.website veya placeholder. */
  websiteDomain: string;
  /** İşletme adı — mock parent header. */
  businessName: string;
  /** Theme variant — embed iframe URL'sine paslanır. */
  theme: 'light' | 'dark';
  /** Layout variant: wall (full review list), spotlight (one featured quote),
   *  badge (single-line trust pill). */
  variant: 'wall' | 'badge' | 'spotlight';
  isTr: boolean;
}

/** The live embed (real iframe, real data) inside a plain page frame, phone or computer wide. */
export default function EmbedBrowserPreview({
  slug,
  websiteDomain,
  businessName,
  theme,
  variant,
  isTr,
}: Props) {
  const [device, setDevice] = useState<'mobile' | 'desktop'>('desktop');

  const embedSrc = `/embed/${encodeURIComponent(slug)}?theme=${theme}&variant=${variant}`;
  const containerMaxWidth = device === 'mobile' ? 380 : undefined;
  // Match the iframe height to the rendered variant height; same map as the
  // owner copy snippet so preview height = production height.
  const iframeHeight =
    variant === 'badge' ? 110 : variant === 'spotlight' ? 320 : 420;

  return (
    <div>
      {/* A phone-wide owner screen shows the phone width anyway. */}
      <Segmented
        className="mb-4 max-sm:hidden"
        ariaLabel={isTr ? 'Önizleme genişliği' : 'Preview width'}
        value={device}
        onChange={setDevice}
        items={[
          { id: 'desktop', label: isTr ? 'Bilgisayar' : 'Computer' },
          { id: 'mobile', label: isTr ? 'Telefon' : 'Phone' },
        ]}
      />

      {/* Browser frame */}
      <div className="overflow-hidden rounded-[20px] ring-1 ring-pn-line">
        <div
          className="mx-auto"
          style={{ maxWidth: containerMaxWidth }}
        >
          {/* Chrome-like address bar */}
          <div className="flex items-center gap-2 border-b border-pn-line bg-pn-canvas px-3 py-2">
            <div
              className="flex-1 truncate text-center text-[13px] text-pn-muted"
            >
              {websiteDomain}
            </div>
          </div>

          {/* Mock parent site content */}
          <div className="bg-white p-4 sm:p-5">
            {/* Mock nav */}
            <div className="mb-4 flex items-center justify-between border-b border-pn-line pb-3">
              <div className="min-w-0 truncate text-[14px] font-medium text-pn-ink">{businessName}</div>
              <div className="flex shrink-0 gap-3 text-[12px] text-pn-muted max-sm:hidden">
                <span>{isTr ? 'Anasayfa' : 'Home'}</span>
                <span>{isTr ? 'Menü' : 'Menu'}</span>
                <span>{isTr ? 'Hakkımızda' : 'About'}</span>
              </div>
            </div>

            {/* The actual embed iframe — live preview */}
            <iframe
              key={`${theme}-${variant}-${device}`}
              src={embedSrc}
              title={isTr ? 'Yorum kutusu önizlemesi' : 'Review box preview'}
              width="100%"
              height={iframeHeight}
              frameBorder="0"
              style={{ border: 'none', display: 'block', maxWidth: '100%' }}
            />

          </div>
        </div>
      </div>

    </div>
  );
}
