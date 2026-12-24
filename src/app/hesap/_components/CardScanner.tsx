'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { useModalDialog } from '@/components/loyalty/customer/useModalDialog';
import { useQrCamera } from '@/components/scan/useQrCamera';
import { readLoyaltyAddress, type LoyaltyAddress } from '@/lib/loyalty-address';
import { haptic } from '@/lib/loyalty-sound';
import { ACCOUNT_COPY, type AccountLocale } from '../account-copy';

/** The camera inside the page: the code on a business's counter, or a card somebody already has. Mounted = open. */
export default function CardScanner({ locale, onFound, onClose }: { locale: AccountLocale; onFound: (address: LoyaltyAddress) => void; onClose: () => void }) {
  const c = ACCOUNT_COPY[locale];
  const ref = useModalDialog();
  const [other, setOther] = useState(false);
  const { videoRef, state } = useQrCamera((value) => {
    const address = readLoyaltyAddress(value, window.location.host);
    if (!address) {
      setOther(true);
      return false;
    }
    haptic([12, 40, 20]);
    onFound(address);
    return true;
  });

  const blocked = state === 'denied' || state === 'none';
  return (
    <dialog
      ref={ref}
      className="hs-scan"
      aria-label={c.scan}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      {!blocked && <video ref={videoRef} className="absolute inset-0 h-full w-full object-cover" muted playsInline />}
      {!blocked && <div className="hs-scan-frame" data-found={state === 'found' || undefined} aria-hidden="true" />}
      <div className="absolute inset-x-0 top-0 flex justify-end p-4 pt-[calc(16px+env(safe-area-inset-top,0px))]">
        <button type="button" className="grid h-12 w-12 place-items-center rounded-full bg-white/15 backdrop-blur" onClick={onClose} aria-label={c.close}>
          <X size={22} aria-hidden="true" />
        </button>
      </div>
      <div className="absolute inset-x-0 bottom-0 px-6 pb-[calc(40px+env(safe-area-inset-bottom,0px))] text-center" role="status">
        {blocked ? (
          <div className="mx-auto max-w-[360px] pb-[26dvh]">
            <p className="text-[24px] font-semibold leading-[1.2] tracking-[-0.02em]">{state === 'denied' ? c.scanDenied : c.scanNone}</p>
            <p className="mt-3 text-[16px] leading-[1.5] text-white/80">{c.scanBlockedLead}</p>
          </div>
        ) : (
          <p className="mx-auto max-w-[320px] text-[17px] font-medium leading-[1.4]">
            {state === 'found' ? c.scanFound : state === 'opening' ? c.scanOpening : other ? c.scanOther : c.scanAim}
          </p>
        )}
      </div>
    </dialog>
  );
}
