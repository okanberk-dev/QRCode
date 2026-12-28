'use client';

// Signed in with Google, no location chosen yet: load the locations of the
// Google account and let the owner pick this business. When one of them is
// the listing they already picked on Google Maps, it is chosen for them.
//
// Google's quota is shared by every Buaze account (CLAUDE.md §5.1.1): the list
// is read once, from the server's copy when it has one, and never retried on
// its own. "Yenile" is the only thing that asks Google again.

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronRight, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { AlertBanner } from '@/components/ui';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import { locationForListing } from '@/lib/google-account-state';
import { ownerGoogleMessage } from '@/lib/google-owner-copy';
import { BANNER_TOUCH_CLS, ownerBodyMessage, ownerBodyMessageOr, useCountdown } from './places-client';

export interface GoogleLocation {
  accountName: string;
  accountId: string;
  locationName: string;
  locationId: string;
  title: string;
  address: string | null;
  placeId: string | null;
  mapsUri: string | null;
  newReviewUri: string | null;
}

const COPY = {
  tr: {
    title: "Google'daki işletmenizi seçin",
    body: 'Google hesabınız bağlandı. Yorumları bu sayfada görünecek işletmeyi seçin.',
    refresh: 'Yenile',
    refreshWait: (n: number) => `Yenile (${n} sn)`,
    choosing: (name: string) => `${name} seçiliyor`,
    saveFailed: 'İşletme seçilemedi. Biraz sonra tekrar deneyin.',
    reconnect: 'Yeniden bağla',
    noProfileTitle: 'Bu Google hesabında işletme profili yok',
    noProfileBody: 'İşletme profili çoğu zaman başka bir Google hesabındadır. Profilin sahibi ya da yöneticisi olan hesapla bağlanın.',
    otherAccount: 'Başka hesapla bağlan',
    checkAgain: 'Yeniden kontrol et',
    createProfile: "Google'da profil oluştur",
    noLocationTitle: 'Profilinizde henüz işletme yok',
    noLocationBody: "Google hesabınızda işletme profili var ama içinde bir işletme yok. Google'da işletmenizi ekleyip doğrulayınca burada görünür.",
    addLocation: "Google'da işletme ekle",
    newTab: '(yeni sekmede açılır)',
  },
  en: {
    title: 'Pick your business on Google',
    body: 'Your Google account is connected. Pick the business whose reviews this page should show.',
    refresh: 'Refresh',
    refreshWait: (n: number) => `Refresh (${n}s)`,
    choosing: (name: string) => `Choosing ${name}`,
    saveFailed: "Couldn't choose the business. Please try again shortly.",
    reconnect: 'Reconnect',
    noProfileTitle: 'This Google account has no business profile',
    noProfileBody: 'The business profile is often under another Google account. Connect with the one that owns or manages it.',
    otherAccount: 'Connect another account',
    checkAgain: 'Check again',
    createProfile: 'Create a profile on Google',
    noLocationTitle: 'No business in your profile yet',
    noLocationBody: 'Your Google account has a business profile, but no business in it. Add and verify it on Google and it shows up here.',
    addLocation: 'Add a business on Google',
    newTab: '(opens in a new tab)',
  },
} as const;

interface Loaded {
  accounts: number;
  locations: GoogleLocation[];
  /** 'empty' = Google gave nothing and there is no copy: do not call it "no profile". */
  source: 'cache' | 'google' | 'empty' | null;
}

export function GoogleLocationPicker({
  restaurantId,
  placeId,
  locale,
  connecting,
  onReconnect,
  onOtherAccount,
  onSelected,
}: {
  restaurantId: string;
  /** Place ID of the listing the owner picked, if any. */
  placeId: string | null;
  locale: 'tr' | 'en';
  connecting: boolean;
  onReconnect: () => void;
  /** Disconnects and opens Google's account chooser. */
  onOtherAccount: () => void;
  onSelected: () => void;
}) {
  const copy = COPY[locale];
  const [data, setData] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ text: string; reconnect: boolean } | null>(null);
  const [notice, setNotice] = useState<{ text: string; kind: 'info' | 'warn' } | null>(null);
  const [saving, setSaving] = useState<GoogleLocation | null>(null);
  const [checkedAgain, setCheckedAgain] = useState(false);
  const cooldown = useCountdown();
  const api = `/api/restaurants/${restaurantId}/google/business/locations`;

  const select = useCallback(
    async (location: GoogleLocation) => {
      setSaving(location);
      setError(null);
      try {
        const res = await fetch(`${api}/select`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accountName: location.accountName, locationName: location.locationName }),
        });
        if (res.ok) {
          onSelected();
          return;
        }
        setError({ text: ownerBodyMessageOr(await res.json().catch(() => null), locale, copy.saveFailed), reconnect: false });
      } catch {
        setError({ text: ownerGoogleMessage('GOOGLE_NETWORK_ERROR', locale), reconnect: false });
      }
      setSaving(null);
    },
    [api, copy.saveFailed, locale, onSelected],
  );

  const load = async (force: boolean): Promise<Loaded | null> => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`${api}${force ? '?force=true' : ''}`);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body) {
        const reconnect = res.status === 401 || body?.code === 'GOOGLE_REAUTH_REQUIRED' || body?.requiresReauth === true;
        setError({
          text: reconnect
            ? ownerGoogleMessage('GOOGLE_REAUTH_REQUIRED', locale)
            : ownerBodyMessage(body, locale, res.status === 429 ? 'CLIENT_THROTTLED' : undefined),
          reconnect,
        });
        return null;
      }
      if (body.warning === 'GOOGLE_API_NOT_PROVISIONED') {
        // Permanent until Google opens access: waiting or another account does not help.
        setNotice({ text: ownerGoogleMessage(body.warning, locale), kind: 'info' });
      } else if (body.warning === 'GOOGLE_RATE_LIMITED' || body.warning === 'CLIENT_THROTTLED') {
        setNotice({ text: ownerGoogleMessage(body.warning === 'GOOGLE_RATE_LIMITED' ? 'reply_busy' : body.warning, locale), kind: 'warn' });
        cooldown.start(60);
      }
      const loaded: Loaded = {
        accounts: Array.isArray(body.accounts) ? body.accounts.length : 0,
        locations: Array.isArray(body.locations) ? body.locations : [],
        source: body.source ?? null,
      };
      setData(loaded);
      return loaded;
    } catch {
      setError({ text: ownerGoogleMessage('GOOGLE_NETWORK_ERROR', locale), reconnect: false });
      return null;
    } finally {
      setLoading(false);
    }
  };

  // Once per mount (the page keys this by business). The ref keeps the React
  // StrictMode double effect from asking twice.
  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void load(false).then((loaded) => {
      const own = loaded ? locationForListing(loaded.locations, placeId) : null;
      if (own) void select(own);
    });
    // Mount-only (see above).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshButton = (
    <button
      type="button"
      onClick={() => void load(true)}
      disabled={loading || cooldown.left > 0}
      className="bz-btn-ghost min-h-11 shrink-0"
    >
      <RefreshCw size={14} className={loading && data ? 'animate-spin' : ''} aria-hidden="true" />
      {cooldown.left > 0 ? copy.refreshWait(cooldown.left) : copy.refresh}
    </button>
  );
  const otherAccountButton = (
    <button type="button" onClick={onOtherAccount} disabled={connecting} className="bz-btn-primary min-h-11 max-sm:w-full">
      {connecting && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
      {copy.otherAccount}
    </button>
  );
  const outside = (href: string, label: string) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="bz-btn-ghost min-h-11 max-sm:w-full">
      {label}
      <ExternalLink size={14} aria-hidden="true" />
      <span className="sr-only"> {copy.newTab}</span>
    </a>
  );

  const head = (title: string, body: string, action?: ReactNode) => (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h2 className="pn-card-title text-pn-ink">{title}</h2>
        <p className="mt-1.5 max-w-[64ch] text-[14px] leading-[1.55] text-pn-muted">{body}</p>
      </div>
      {action}
    </div>
  );

  const errorBanner = error && (
    <div className="space-y-2">
      <AlertBanner kind="danger" onDismiss={() => setError(null)} className={BANNER_TOUCH_CLS}>
        {error.text}
      </AlertBanner>
      {error.reconnect && (
        <button type="button" onClick={onReconnect} disabled={connecting} className="bz-btn-primary min-h-11">
          {copy.reconnect}
        </button>
      )}
    </div>
  );
  const noticeBanner = notice && <AlertBanner kind={notice.kind}>{notice.text}</AlertBanner>;

  // Google answered (or its last answer is saved) and the list is empty.
  const known = data && data.source !== 'empty' && !notice && !loading;
  if (known && data.accounts === 0) {
    return (
      <div className="space-y-4">
        {head(copy.noProfileTitle, copy.noProfileBody)}
        {errorBanner}
        <div className="flex flex-wrap gap-2">
          {otherAccountButton}
          {!checkedAgain && (
            <button
              type="button"
              onClick={() => {
                setCheckedAgain(true);
                void load(true);
              }}
              className="bz-btn-ghost min-h-11 max-sm:w-full"
            >
              {copy.checkAgain}
            </button>
          )}
          {outside('https://business.google.com/create', copy.createProfile)}
        </div>
      </div>
    );
  }
  if (known && data.locations.length === 0) {
    return (
      <div className="space-y-4">
        {head(copy.noLocationTitle, copy.noLocationBody)}
        {errorBanner}
        <div className="flex flex-wrap gap-2">
          {outside('https://business.google.com/locations', copy.addLocation)}
          {refreshButton}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {head(copy.title, copy.body, refreshButton)}
      {errorBanner}
      {noticeBanner}
      {notice?.kind === 'warn' && data?.accounts === 0 && otherAccountButton}
      {saving ? (
        <p role="status" className="flex items-center gap-2 text-[14px] text-pn-ink">
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          {copy.choosing(saving.title)}
        </p>
      ) : loading && !data ? (
        <div className="space-y-2" aria-busy="true">
          <SkBox className="h-14 w-full rounded-[16px]" />
          <SkBox className="h-14 w-full rounded-[16px]" />
        </div>
      ) : data && data.locations.length > 0 ? (
        <ul className="grid gap-2">
          {data.locations.map((location) => (
            <li key={`${location.accountName}:${location.locationName}`}>
              <button
                type="button"
                onClick={() => void select(location)}
                className="flex min-h-14 w-full items-center gap-3 rounded-[16px] bg-pn-canvas px-4 py-3 text-left transition-colors duration-200 hover:bg-[#EDEDED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium text-pn-ink">{location.title}</span>
                  {location.address && (
                    <span className="mt-0.5 block truncate text-[13px] text-pn-muted">{location.address}</span>
                  )}
                </span>
                <ChevronRight size={18} className="shrink-0 text-pn-muted" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
