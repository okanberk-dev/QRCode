'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { PLATFORMS, PulseSelect, type PlatformId } from '@/components/ui';

// Maps the UI platform key (used by `<PlatformChip>` and the Pulse design
// vocabulary) to the value stored in `Restaurant.defaultRedirectPlatform`
// — which mirrors `Feedback.platform` (CLAUDE.md §5).
const STORAGE_VALUE: Record<PlatformId, string> = {
  google: 'google',
  yemeksepeti: 'yemeksepeti',
  getir: 'getir',
  trendyol: 'trendyol_go',
  trendyol_go: 'trendyol_go',
  tripadvisor: 'tripadvisor',
  airbnb: 'airbnb',
  booking: 'booking',
  yandex: 'yandex',
  foursquare: 'foursquare',
  yelp: 'yelp',
  trustpilot: 'trustpilot',
  zomato: 'zomato',
  custom: 'custom',
};

// Reverse map: stored value → display label. Used for the orphan warning when
// a stored default refers to a platform whose URL has been cleared since.
const STORAGE_LABEL: Record<string, string> = {
  google: 'Google',
  yemeksepeti: 'Yemeksepeti',
  getir: 'Getir',
  trendyol_go: 'Uber Eats Trendyol Go',
  tripadvisor: 'Tripadvisor',
  airbnb: 'Airbnb',
  booking: 'Booking',
  yandex: 'Yandex',
  foursquare: 'Foursquare',
  yelp: 'Yelp',
  trustpilot: 'Trustpilot',
  zomato: 'Zomato',
  custom: 'Custom',
};

const SAVED_NOTICE_MS = 2500;

interface DefaultRedirectPickerProps {
  restaurantId: string;
  enabledPlatforms: PlatformId[];
  /** Initial selection. NULL → "Otomatik" (resolver walks the sector chain). */
  initialValue: string | null;
  locale: 'tr' | 'en';
  /** Fires after a successful PUT so the parent can keep its row in sync. */
  onSaved?: (next: string | null) => void;
  /** Id of a visible label element — names the chip group for AT. */
  labelId?: string;
}

const AUTO_KEY = 'auto' as const;

export default function DefaultRedirectPicker({
  restaurantId,
  enabledPlatforms,
  initialValue,
  locale,
  onSaved,
  labelId,
}: DefaultRedirectPickerProps) {
  const isTr = locale === 'tr';
  const [selected, setSelected] = useState<string | null>(initialValue);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();
  const savedTimer = useRef<number | null>(null);

  // Controlled resync — parent rows change after a save elsewhere on the page
  // (e.g. the URL of the default platform was just cleared). The previous
  // version only read `initialValue` once and relied on a composite `key`
  // remount from the caller.
  useEffect(() => {
    setSelected(initialValue);
  }, [initialValue]);

  useEffect(
    () => () => {
      if (savedTimer.current) window.clearTimeout(savedTimer.current);
    },
    [],
  );

  const flashSaved = () => {
    setSaved(true);
    if (savedTimer.current) window.clearTimeout(savedTimer.current);
    savedTimer.current = window.setTimeout(() => setSaved(false), SAVED_NOTICE_MS);
  };

  const persistDefault = (next: string | null) => {
    if (isPending) return;
    const previous = selected;
    setSelected(next); // optimistic
    setError(null);
    setSaved(false);

    startTransition(async () => {
      try {
        const res = await fetch(`/api/restaurants/${restaurantId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ defaultRedirectPlatform: next }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          setError(
            data?.error ||
              (isTr ? 'Seçiminiz kaydedilemedi. Yeniden deneyin.' : 'Could not save your choice. Try again.'),
          );
          setSelected(previous); // revert
          return;
        }
        onSaved?.(next);
        flashSaved();
      } catch {
        setError(isTr ? 'Bağlantı kurulamadı. Yeniden deneyin.' : 'No connection. Try again.');
        setSelected(previous);
      }
    });
  };

  // Detect orphan default: the stored value refers to a platform that is no
  // longer usable (URL cleared, toggle switched off, or entitlement locked)
  // so it isn't in `enabledPlatforms` anymore. In that case the public
  // resolver silently moves on to the next usable platform of the sector
  // chain — which the owner has no way to discover unless we surface it here.
  const enabledStorageValues = enabledPlatforms.map((id) => STORAGE_VALUE[id]);
  const isOrphan =
    selected !== null && selected !== '' && !enabledStorageValues.includes(selected);
  const orphanLabel = isOrphan ? STORAGE_LABEL[selected] || selected : null;

  return (
    <>
      <PulseSelect
        aria-labelledby={labelId}
        ariaLabel={labelId ? undefined : isTr ? 'Önce açılacak yorum sayfası' : 'Review page that opens first'}
        className="w-full"
        value={selected || AUTO_KEY}
        disabled={isPending || (enabledPlatforms.length === 0 && !isOrphan)}
        onChange={(value) => {
          const next = value === AUTO_KEY ? null : value;
          if (next !== (selected || null)) persistDefault(next);
        }}
        options={[
          { value: AUTO_KEY, label: isTr ? 'Otomatik' : 'Automatic' },
          ...enabledPlatforms.map((id) => ({ value: STORAGE_VALUE[id], label: PLATFORMS[id].label })),
          ...(isOrphan && selected
            ? [{ value: selected, label: isTr ? `${orphanLabel} (kullanılamıyor)` : `${orphanLabel} (not available)` }]
            : []),
        ]}
      />
      {isOrphan ? (
        // The stored platform cannot be used any more (link removed, switched
        // off or locked): customers silently go to the next one, so say it.
        <p role="alert" className="mt-2 text-[13px] leading-[1.5] text-pn-warn">
          {isTr
            ? `${orphanLabel} şu an kullanılamıyor; müşteriler sıradaki bağlı platforma geçiyor. Başka bir platform seçin ya da bağlantısını yeniden ekleyin.`
            : `${orphanLabel} cannot be used right now; customers go to the next connected platform. Pick another one or add its link again.`}
        </p>
      ) : (
        <p className="mt-2 text-[13px] leading-[1.5] text-pn-muted">
          {enabledPlatforms.length === 0
            ? isTr
              ? 'Seçmek için önce bir yorum sayfası bağlayın.'
              : 'Connect a review page first to choose one.'
            : isTr
              ? 'Otomatikte, sektörünüze en uygun bağlı platform açılır.'
              : 'Automatic opens the connected platform that fits your sector best.'}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-[13px] text-pn-negative">
          {error}
        </p>
      )}
      {/* Always mounted so the change is announced; takes no space while empty. */}
      <p role="status" aria-live="polite" className="text-[13px] text-pn-positive [&:not(:empty)]:mt-1">
        {saved ? (isTr ? 'Kaydedildi' : 'Saved') : ''}
      </p>
    </>
  );
}
