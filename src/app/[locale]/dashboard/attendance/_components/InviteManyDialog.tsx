'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Modal } from '@/components/ui';
import type { AttendancePageData, PanelLocale, PanelStaff } from '@/lib/attendance-panel';
import { accessCopy } from './access-copy';
import { HandOverList, slipsOf, useHandOver, WayChoice } from './HandOver';
import { PrintSlipsButton } from './StaffSlips';
import { setupCopy } from './setup-copy';
import { BusyButton } from './setup-kit';

/** Everybody on the list who has no way into their panel yet, in one go. */
export default function InviteManyDialog({ locale, data, people: chosen, onClose }: { locale: PanelLocale; data: AttendancePageData; people: readonly PanelStaff[]; onClose: () => void }) {
  const t = setupCopy(locale);
  const a = accessCopy(locale);
  const router = useRouter();
  const handOver = useHandOver(locale, data.restaurantId);
  // The list behind the dialog moves on while it works; the people of this round stay.
  const [people] = useState(chosen);
  const [way, setWay] = useState<'invite' | 'password'>('invite');
  const started = handOver.items.length > 0;
  const start = async () => {
    await handOver.start(people, way);
    router.refresh();
  };
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (started) ok.current?.focus();
  }, [started]);

  return (
    <Modal
      title={started && !handOver.working ? a.many.done[way] : a.many.title}
      onClose={onClose}
      size={680}
      closeGuard={() => handOver.unhanded}
      closeConfirm={a.handOver.notHanded}
      footer={
        started ? (
          <div className="flex w-full gap-2 sm:justify-end">
            <PrintSlipsButton
              people={slipsOf(handOver.items, data.slug)}
              businessName={data.restaurantName}
              locale={locale}
              disabled={handOver.working}
              onPrinted={handOver.markPrinted}
              className="bz-btn inline-flex items-center justify-center max-sm:flex-1 max-sm:!px-3"
            />
            <button ref={ok} type="button" className="bz-btn-primary max-sm:flex-1 max-sm:justify-center" onClick={onClose}>
              {t.ok}
            </button>
          </div>
        ) : (
          <div className="flex w-full gap-2 sm:justify-end">
            <button type="button" className="bz-btn max-sm:flex-1" onClick={onClose}>
              {t.cancel}
            </button>
            <BusyButton className="bz-btn-primary inline-flex items-center justify-center max-sm:flex-1" busy={false} onClick={() => void start()}>
              {a.many.submit[way]}
            </BusyButton>
          </div>
        )
      }
    >
      {started ? (
        <>
          <p className="mb-2 max-w-[62ch] text-[14px] leading-[1.5] text-[#525252]">{a.handOver.lead[way]}</p>
          <HandOverList locale={locale} businessName={data.restaurantName} slug={data.slug} handOver={handOver} />
        </>
      ) : (
        <>
          <WayChoice locale={locale} value={way} onChange={(next) => next !== 'number' && setWay(next)} ways={['invite', 'password']} />
          <p className="mt-5 border-t border-pn-line pt-5 text-[14px] leading-[1.6] text-pn-ink">
            <span className="text-[#666666]">{a.many.who(people.length)}</span> {people.map((person) => person.name).join(', ')}
          </p>
        </>
      )}
    </Modal>
  );
}
