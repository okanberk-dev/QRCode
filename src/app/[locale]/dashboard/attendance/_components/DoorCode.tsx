'use client';

// The two ways to put the door's address on the wall, shared by the settings
// and the setup wizard: the printed sign and the NFC tag.
import { useEffect, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { Copy, Nfc, Printer } from 'lucide-react';
import type { AttendancePageData, PanelLocale, PanelSettings } from '@/lib/attendance-panel';
import { webNfcSupported } from '@/lib/web-nfc';
import { PosterPreview } from './DoorPoster';
import { setupCopy } from './setup-copy';
import { CopyButton, useQrShape } from './setup-kit';

const DoorPosterDialog = dynamic(() => import('./DoorPosterDialog'), { ssr: false });
const NfcDialog = dynamic(() => import('@/components/panel/nfc/NfcDialog'), { ssr: false });

const PREVIEW_WIDTH = 148;

/** A small picture of the sign next to what to do with it. */
export function PrintSign({ locale, data, settings, children }: { locale: PanelLocale; data: AttendancePageData; settings: PanelSettings; children: ReactNode }) {
  const t = setupCopy(locale);
  const [open, setOpen] = useState(false);
  const qr = useQrShape(settings.doorUrl, 'Q');
  return (
    <div className="flex gap-5 max-sm:gap-4">
      {/* Faded while the phone is to scan the other code beside it, the one for the door's place. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t.poster.open}
        className="shrink-0 self-start rounded-[8px] transition-transform duration-200 active:scale-[.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-4 max-sm:hidden [body:has([data-place-code])_&]:opacity-15 [body:has([data-place-code])_&]:blur-[3px]"
      >
        {qr ? (
          <PosterPreview format="a4" width={PREVIEW_WIDTH} data={{ locale, businessName: data.restaurantName, qr, nfcSpot: false, geoNote: settings.geoCheck }} />
        ) : (
          <span className="block rounded-[6px] bg-[#EDEDED]" style={{ width: PREVIEW_WIDTH, height: Math.round(PREVIEW_WIDTH * 1.412) }} />
        )}
      </button>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-4">
        <div className="text-[14px] leading-[1.55] text-[#525252]">{children}</div>
        <button type="button" className="bz-btn inline-flex items-center justify-center max-sm:w-full" onClick={() => setOpen(true)}>
          <Printer size={16} aria-hidden="true" />
          {t.print}
        </button>
      </div>
      {open && <DoorPosterDialog locale={locale} data={{ ...data, settings }} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** Writes the tag from an Android phone; anywhere else the address is copied for a tag app. */
export function NfcTag({ locale, url }: { locale: PanelLocale; url: string }) {
  const t = setupCopy(locale).nfc;
  const [canWrite, setCanWrite] = useState(false);
  const [writing, setWriting] = useState(false);
  useEffect(() => setCanWrite(webNfcSupported()), []);
  return (
    <div>
      <h3 className="text-[15px] font-medium text-pn-ink">{t.title}</h3>
      <p className="mt-1 text-[14px] leading-[1.55] text-[#525252]">
        {t.what} {canWrite ? '' : t.elsewhere}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {canWrite && (
          <button type="button" className="bz-btn inline-flex items-center justify-center max-sm:w-full" onClick={() => setWriting(true)}>
            <Nfc size={16} aria-hidden="true" />
            {t.write}
          </button>
        )}
        <CopyButton
          className="bz-btn inline-flex items-center justify-center max-sm:w-full"
          icon={<Copy size={16} aria-hidden="true" />}
          text={url}
          label={t.copy}
          done={t.copied}
          failed={setupCopy(locale).copyFailed}
        />
      </div>
      {writing && <NfcDialog locale={locale} mode="write" target="door" url={url} title={t.dialogTitle} onClose={() => setWriting(false)} />}
    </div>
  );
}
