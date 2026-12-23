'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { PLACE_MAX_ACCURACY_M } from '@/lib/attendance';
import type { PanelLocale, PanelSettings } from '@/lib/attendance-panel';
import { readPhonePosition } from '@/lib/geo-client';
import { attendanceErrorText, attendanceRequest } from './attendance-client';
import { QrImage, useQrShape } from './setup-kit';
import { setupCopy } from './setup-copy';

const POLL_MS = 3_000;

type Link = { url: string; until: number } | 'over' | null;

/**
 * Where the door is. A phone saves it by standing there; a computer cannot
 * stand at the door, so it shows a code for the phone and waits.
 */
export function PlacePicker({
  locale,
  restaurantId,
  place,
  onSaved,
  onBusy,
}: {
  locale: PanelLocale;
  restaurantId: string;
  place: PanelSettings['place'];
  /** After the position is saved, here or by the phone. */
  onSaved: (place: NonNullable<PanelSettings['place']>) => void;
  /** True while this phone reads and saves its position. */
  onBusy?: (busy: boolean) => void;
}) {
  const t = setupCopy(locale).place;
  const [isPhone, setIsPhone] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; help?: readonly string[] } | null>(null);
  const [link, setLink] = useState<Link>(null);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => setIsPhone('geolocation' in navigator && window.matchMedia('(pointer: coarse)').matches), []);

  const arrived = useRef((next: NonNullable<PanelSettings['place']>) => onSaved(next));
  arrived.current = (next) => {
    setLink(null);
    setError(null);
    setJustSaved(true);
    onSaved(next);
  };

  // The computer waits for the phone: only while it is looked at, until the link is too old.
  const until = link && link !== 'over' ? link.until : null;
  const before = useRef('');
  useEffect(() => {
    if (until === null) return;
    let stopped = false;
    let timer = 0;
    const look = async () => {
      if (stopped || document.visibilityState !== 'visible') return;
      if (Date.now() > until) return setLink('over');
      try {
        const { place: now } = await attendanceRequest<{ place: PanelSettings['place'] }>(restaurantId, 'place', { method: 'GET' });
        if (stopped) return;
        if (now && JSON.stringify(now) !== before.current) return arrived.current(now);
      } catch {
        // Asked again in a moment.
      }
      if (!stopped) timer = window.setTimeout(look, POLL_MS);
    };
    const wake = () => {
      window.clearTimeout(timer);
      void look();
    };
    timer = window.setTimeout(look, POLL_MS);
    document.addEventListener('visibilitychange', wake);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [until, restaurantId]);

  const fail = (err: unknown) => setError({ text: attendanceErrorText(err, locale) });

  const saveHere = async () => {
    setBusy(true);
    onBusy?.(true);
    setError(null);
    setJustSaved(false);
    const found = await readPhonePosition();
    if (found === 'refused') setError({ text: t.refused, help: t.refusedHelp });
    else if (found === 'unavailable') setError({ text: t.notFound });
    else if (found.accuracy > PLACE_MAX_ACCURACY_M) setError({ text: t.rough(Math.round(found.accuracy)) });
    else {
      try {
        const { settings } = await attendanceRequest<{ settings: PanelSettings }>(restaurantId, 'place', { method: 'PUT', body: found });
        if (settings.place) arrived.current(settings.place);
      } catch (err) {
        fail(err);
      }
    }
    setBusy(false);
    onBusy?.(false);
  };

  const showCode = async () => {
    setBusy(true);
    setError(null);
    setJustSaved(false);
    try {
      const answer = await attendanceRequest<{ url: string; minutes: number }>(restaurantId, 'place', { method: 'POST', body: {} });
      before.current = JSON.stringify(place);
      setLink({ url: answer.url, until: Date.now() + answer.minutes * 60_000 });
    } catch (err) {
      fail(err);
    }
    setBusy(false);
  };

  const waiting = link !== null && link !== 'over';
  return (
    <div className="space-y-3">
      {place && !waiting && (
        <div className="pn-row flex-wrap">
          <span className="pn-row-icon">
            <MapPin size={17} aria-hidden="true" />
          </span>
          <p role="status" className="min-w-0 flex-1 basis-[180px] text-[14px] leading-[1.45] text-pn-ink">
            {justSaved ? <span className="font-medium text-[#23863A]">{t.savedNow}</span> : <span className="font-medium">{t.savedAlready}</span>}
            <span className="block text-[13px] text-[#737373]">{t.savedFacts(place.setOn, place.accuracy)}</span>
          </p>
          <a
            className="inline-flex min-h-[44px] items-center rounded-full px-2 text-[14px] font-medium text-pn-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
            href={`https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t.map}
          </a>
        </div>
      )}

      {waiting ? (
        <PlaceCode locale={locale} url={link.url} onCancel={() => setLink(null)} />
      ) : (
        isPhone !== null && (
          <>
            {!place && !error && link !== 'over' && <p className="text-[14px] leading-[1.5] text-[#525252]">{isPhone ? t.standThere : t.needPhone}</p>}
            {link === 'over' && (
              <p role="status" className="text-[14px] text-[#525252]">
                {t.linkOver}
              </p>
            )}
            {error && (
              <div role="alert" className="text-[14px] leading-[1.5] text-[#D92D20]">
                <p>{error.text}</p>
                {error.help?.map((line) => (
                  <p key={line} className="mt-1 text-[13px] text-[#525252]">
                    {line}
                  </p>
                ))}
              </div>
            )}
            <button type="button" className="bz-btn inline-flex items-center justify-center max-sm:w-full" disabled={busy} onClick={() => void (isPhone ? saveHere() : showCode())}>
              {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <MapPin size={16} aria-hidden="true" />}
              {busy && isPhone ? t.reading : place ? t.saveAgain : t.save}
            </button>
          </>
        )
      )}
    </div>
  );
}

function PlaceCode({ locale, url, onCancel }: { locale: PanelLocale; url: string; onCancel: () => void }) {
  const t = setupCopy(locale);
  const shape = useQrShape(url);
  return (
    <div data-place-code="" className="flex flex-wrap items-center gap-5 rounded-[18px] bg-pn-canvas p-4">
      <div className="flex h-[176px] w-[176px] items-center justify-center rounded-[14px] bg-white p-3">
        {shape ? <QrImage shape={shape} size="152px" label={t.place.codeLabel} /> : <Loader2 size={18} className="animate-spin text-[#9A9A9A]" aria-label={t.loading} />}
      </div>
      <div className="min-w-0 flex-1 basis-[200px]">
        <p className="text-[15px] font-medium leading-[1.4] text-pn-ink">{t.place.scanTitle}</p>
        <p className="mt-1.5 text-[13px] leading-[1.5] text-[#737373]">{t.place.scanLead}</p>
        <p role="status" className="mt-3 flex items-center gap-2 text-[13px] text-[#525252]">
          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          {t.place.waiting}
        </p>
        <button type="button" className="bz-btn mt-3 !bg-white" onClick={onCancel}>
          {t.cancel}
        </button>
      </div>
    </div>
  );
}
