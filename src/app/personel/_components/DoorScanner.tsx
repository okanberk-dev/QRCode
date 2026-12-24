'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ScanLine, X } from 'lucide-react';
import { useQrCamera } from '@/components/scan/useQrCamera';
import { readDoorAddress } from '@/lib/attendance-door-view';
import { haptic } from '@/lib/loyalty-sound';
import { staffCopy } from '../_lib/copy';

/** "Kapıdaki kodu okut": the camera inside the page, then the door page as if the phone's own camera had opened it. */
export default function DoorScanner({ locale, slugs, kind }: { locale: 'tr' | 'en'; slugs: string[]; kind: 'in' | 'out' }) {
  const t = staffCopy(locale);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" className="ms-button" data-kind={kind} onClick={() => setOpen(true)}>
        <ScanLine size={22} aria-hidden="true" />
        {t.scan}
      </button>
      {open && <Camera locale={locale} slugs={slugs} onClose={close} />}
    </>
  );
}

function Camera({ locale, slugs, onClose }: { locale: 'tr' | 'en'; slugs: string[]; onClose: () => void }) {
  const t = staffCopy(locale).scanner;
  const ref = useRef<HTMLDialogElement>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const { videoRef, state } = useQrCamera((value) => {
    const code = readDoorAddress(value);
    if (!code || !slugs.includes(code.slug)) {
      setWrong(code ? t.otherDoor : t.notDoor);
      return false;
    }
    haptic([12, 40, 20]);
    window.location.assign(code.href);
    return true;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const blocked = state === 'denied' || state === 'none';
  return (
    <dialog ref={ref} className="sp-scan" aria-label={t.title} onClose={onClose}>
      {!blocked && <video ref={videoRef} className="absolute inset-0 h-full w-full object-cover" muted playsInline />}
      {!blocked && <div className="sp-scan-frame" data-found={state === 'found' || undefined} aria-hidden="true" />}
      <div className="absolute inset-x-0 top-0 flex justify-end p-4 pt-[calc(16px+env(safe-area-inset-top,0px))]">
        <button type="button" className="grid h-12 w-12 place-items-center rounded-full bg-white/15 backdrop-blur" onClick={() => ref.current?.close()} aria-label={t.close}>
          <X size={22} aria-hidden="true" />
        </button>
      </div>
      <div className="absolute inset-x-0 bottom-0 px-6 pb-[calc(40px+env(safe-area-inset-bottom,0px))] text-center" role="status">
        {blocked ? (
          <div className="mx-auto max-w-[360px] pb-[24dvh]">
            <p className="text-[24px] font-semibold leading-[1.2] tracking-[-0.02em]">{state === 'denied' ? t.denied : t.none}</p>
            <p className="mt-3 text-[16px] leading-[1.5] text-white/75">{state === 'denied' ? t.deniedLead : t.noneLead}</p>
          </div>
        ) : (
          <p className="mx-auto max-w-[320px] text-[17px] font-medium leading-[1.4]">
            {state === 'found' ? t.found : state === 'opening' ? t.opening : (wrong ?? t.title)}
          </p>
        )}
      </div>
    </dialog>
  );
}
