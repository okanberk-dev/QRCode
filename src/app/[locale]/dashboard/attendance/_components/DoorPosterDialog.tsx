'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Printer } from 'lucide-react';
import { APSwitch, AlertBanner, Modal } from '@/components/ui';
import { PX_PER_MM, usePrintHost } from '@/components/panel/print/usePrintHost';
import type { AttendancePageData, PanelLocale } from '@/lib/attendance-panel';
import { POSTER_FORMATS, POSTER_SIZE, PosterPreview, PosterSheet, type PosterData, type PosterFormat } from './DoorPoster';
import { setupCopy } from './setup-copy';
import { useQrShape } from './setup-kit';

const PREVIEW = { w: 330, h: 440 };

/** Choose the paper, see the sign, print it. The code is the same every time. */
export default function DoorPosterDialog({ locale, data, onClose }: { locale: PanelLocale; data: AttendancePageData; onClose: () => void }) {
  const t = setupCopy(locale);
  const settings = data.settings;
  const [format, setFormat] = useState<PosterFormat>('a4');
  const [nfcSpot, setNfcSpot] = useState(false);
  // Level Q survives a scratch or a coffee stain on a sign that hangs for years.
  const qr = useQrShape(settings?.doorUrl ?? null, 'Q');
  const { host, print } = usePrintHost();
  if (!settings) return null;

  const poster: PosterData | null = qr && { locale, businessName: data.restaurantName, qr, nfcSpot, geoNote: settings.geoCheck };
  const { w, h } = POSTER_SIZE[format];
  // On a phone the sheet is 92% of the screen, less its own margins and the grey box around the sign.
  const room = typeof window === 'undefined' ? PREVIEW.w : Math.min(PREVIEW.w, window.innerWidth * 0.92 - 80);
  const width = Math.round(Math.min(room, (PREVIEW.h * w) / h, w * PX_PER_MM));

  return (
    <Modal
      title={t.poster.title}
      onClose={onClose}
      size={860}
      footer={
        <div className="flex w-full items-center justify-between gap-4">
          <p className="hidden max-w-[52ch] text-[13px] leading-[1.45] text-[#737373] sm:block">{t.poster.paper}</p>
          <div className="flex gap-2 max-sm:w-full">
            <button type="button" className="bz-btn max-sm:flex-1" onClick={onClose}>
              {t.close}
            </button>
            <button type="button" className="bz-btn-primary inline-flex items-center justify-center max-sm:flex-1" disabled={!poster || host !== null} onClick={print}>
              {host ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Printer size={16} aria-hidden="true" />}
              {t.print}
            </button>
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[minmax(0,1fr)_362px]">
        <div className="min-w-0 space-y-5">
          {settings.doorMode === 'screen' && <AlertBanner kind="warn">{t.poster.screenOnly}</AlertBanner>}
          <fieldset>
            <legend className="mb-2 text-[14px] font-medium text-pn-ink">{t.poster.size}</legend>
            <div className="grid gap-2">
              {POSTER_FORMATS.map((id) => {
                const on = id === format;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setFormat(id)}
                    className={`min-h-[64px] rounded-[18px] px-4 py-3 text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent ${
                      on ? 'bg-pn-accent-soft shadow-[inset_0_0_0_1.5px_var(--color-pn-accent)]' : 'bg-[#F6F6F6] hover:bg-[#EDEDED]'
                    }`}
                  >
                    <span className="block text-[14px] font-medium text-pn-ink">{t.poster.formats[id].name}</span>
                    <span className="mt-0.5 block text-[13px] leading-[1.45] text-[#737373]">{t.poster.formats[id].use}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          <APSwitch size="sm" checked={nfcSpot} onChange={setNfcSpot} label={t.poster.spot} sublabel={t.poster.spotHint} className="min-h-[44px]" />
        </div>
        <div className="flex min-h-[300px] items-center justify-center rounded-[24px] bg-[#F6F6F6] p-4">
          {poster ? (
            <PosterPreview format={format} data={poster} width={width} />
          ) : (
            <Loader2 size={20} className="animate-spin text-[#9A9A9A]" aria-label={t.loading} />
          )}
        </div>
        <p className="text-[13px] leading-[1.45] text-[#737373] sm:hidden">{t.poster.paper}</p>
      </div>
      {host && poster && createPortal(<PosterSheet format={format} data={poster} />, host)}
    </Modal>
  );
}
