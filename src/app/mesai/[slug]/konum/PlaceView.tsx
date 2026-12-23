'use client';

import { useState } from 'react';
import { MapPin } from 'lucide-react';
import type { DoorLocale } from '@/lib/attendance-door-view';
import { PLACE_MAX_ACCURACY_M } from '@/lib/attendance';
import { readPhonePosition } from '@/lib/geo-client';
import { haptic } from '@/lib/loyalty-sound';
import { distanceText, doorCopy } from '../../_lib/copy';
import { send } from '../../_lib/send';

interface Props {
  locale: DoorLocale;
  slug: string;
  businessName: string;
  /** Null when the link is too old. */
  pass: string | null;
}

export default function PlaceView({ locale, slug, businessName, pass }: Props) {
  const t = doorCopy(locale);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  // To the metre, as the owner's page shows it; `distanceText` rounds to tens.
  const exact = (meters: number) => (meters < 1000 ? `${Math.round(meters)} m` : distanceText(meters, locale));
  const [over, setOver] = useState<null | 'expired' | 'closed'>(pass === null ? 'expired' : null);

  async function save() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const found = await readPhonePosition();
    if (found === 'refused') setError(t.placeRefused);
    else if (found === 'unavailable') setError(t.placeNotFound);
    else if (found.accuracy > PLACE_MAX_ACCURACY_M) setError(t.placeRough(exact(found.accuracy)));
    else {
      const res = await send(`/mesai/${slug}/konum/save`, { pass, ...found });
      if (res.ok) {
        haptic([14, 50, 26]);
        setSaved(exact(found.accuracy));
      } else if (res.code === 'PASS_EXPIRED') setOver('expired');
      else if (res.code === 'CLOSED') setOver('closed');
      else setError(t.errors[res.code] ?? t.errors.DEFAULT);
    }
    setBusy(false);
  }

  const [title, lead] = saved
    ? [t.placeDoneTitle, `${t.placeDoneLead(saved)} ${t.placeTry}`]
    : over
      ? over === 'closed'
        ? [t.closedTitle, t.placeClosedLead]
        : [t.placeExpiredTitle, t.placeExpiredLead]
      : [t.placeTitle, t.placeLead];

  return (
    <div className="ms-page flex flex-col" lang={locale}>
      <header className="mx-auto w-full max-w-[460px] px-5 pt-[calc(24px+env(safe-area-inset-top,0px))]">
        <p className="truncate text-[15px] font-semibold">{businessName}</p>
      </header>
      <main className="mx-auto flex w-full max-w-[460px] flex-1 flex-col px-5 pt-12">
        <span
          className={`inline-flex h-16 w-16 items-center justify-center rounded-full ${saved ? 'bg-[var(--ms-lime)] text-[var(--ms-ink)]' : 'bg-[var(--ms-ink)] text-[var(--ms-lime)]'}`}
        >
          <MapPin size={28} strokeWidth={2} aria-hidden="true" />
        </span>
        <div role={saved || over ? 'status' : undefined}>
          <h1 className="mt-6 text-balance text-[32px] leading-[1.12]">{title}</h1>
          <p className="mt-3 text-[17px] leading-[1.5] text-[var(--ms-muted)]">{lead}</p>
        </div>
      </main>
      {!saved && !over && (
        <div className="ms-actions mx-auto w-full max-w-[460px]">
          {error && (
            <p role="alert" className="ms-alert mb-3 font-medium">
              {error}
            </p>
          )}
          <button type="button" className="ms-button" data-kind="in" disabled={busy} onClick={save}>
            {busy ? t.placeSaving : t.placeSave}
          </button>
        </div>
      )}
    </div>
  );
}
