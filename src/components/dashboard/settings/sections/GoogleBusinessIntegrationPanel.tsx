"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertBanner } from "@/components/ui";
import { GoogleConnectFlashBanner } from "@/components/dashboard/google/GoogleConnectFlashBanner";
import { PlacesBusinessPicker } from "@/components/dashboard/google/PlacesBusinessPicker";
import { ownerBodyMessage, type PlacesPickerRestaurant } from "@/components/dashboard/google/places-client";
import { ownerGoogleMessage } from "@/lib/google-owner-copy";
import { resolveRestaurantPlaceId } from "@/lib/google-places";
import { PlatformCard } from "@/components/dashboard/platforms/PlatformCard";
import { formatRelativeTime } from "@/lib/platform-link-status";

const TEXT_ACTION =
  "inline-flex min-h-[44px] items-center rounded-full px-2 text-[14px] text-pn-ink underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-pn-accent";

interface RestaurantData {
  id: string;
  name?: string;
  category?: string;
  address?: string | null;
  city?: string | null;
  googlePlaceId?: string | null;
  googleReviewUrl?: string | null;
}

interface GoogleBusinessIntegrationPanelProps {
  restaurant: RestaurantData;
  locale: "tr" | "en";
  dirty: boolean;
  returnTo?: string;
  /**
   * Owner panels pass the Google Reviews page here: once the business is
   * matched, a link points to its rating / profile check. Omitted by the admin
   * hub (an owner URL means nothing there).
   */
  profileHref?: string | null;
  onGoogleLinkSelected: (next: {
    googlePlaceId: string | null;
    googleReviewUrl: string | null;
    googleEnabled: boolean;
  }) => void;
}

interface GoogleStatus {
  googleReviewManagementEnabled: boolean;
  placesConfigured: boolean;
  oauthConfigured: boolean;
  connected: boolean;
  selectedLocation: GoogleLocation | null;
  syncedAt: string | null;
}

interface GoogleLocation {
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

export function GoogleBusinessIntegrationPanel({
  restaurant,
  locale,
  dirty,
  returnTo,
  profileHref = null,
  onGoogleLinkSelected,
}: GoogleBusinessIntegrationPanelProps) {
  const isTr = locale === "tr";
  const [status, setStatus] = useState<GoogleStatus | null>(null);
  const [locations, setLocations] = useState<GoogleLocation[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(false);
  const [locationsError, setLocationsError] = useState<string | null>(null);
  // 429 GOOGLE_RATE_LIMITED durumunda backend stale cache + warning döner;
  // bu durumda error değil sarı uyarı + retry-after countdown göster.
  const [locationsNotice, setLocationsNotice] = useState<string | null>(null);
  const [locationsRetryAfter, setLocationsRetryAfter] = useState<number | null>(null);
  // §38.238 — Google Cloud kotası 0 (API provision edilmemiş). Geçici
  // rate-limit'ten ayrı tutulur: kalıcı, owner tarafında yapılacak bir şey yok.
  const [apiNotProvisioned, setApiNotProvisioned] = useState(false);
  // Auto-retry guard: backend "X saniye sonra" diyince countdown 0'a
  // gelince tek seferlik otomatik refresh tetiklensin. Sonsuz loop'tan
  // korunmak için tek-seferlik flag tutulur.

  // 429 retry-after countdown: backend "X saniye sonra yenile" diyince
  // butonu disabled tut + her saniye azaltarak görsel feedback ver.
  // Countdown 0'a ulaşınca tek-seferlik auto-retry tetikle (kullanıcı
  // sayfada bekliyorsa elle tekrar tıklamasın). CLAUDE.md §5.1.
  useEffect(() => {
    if (locationsRetryAfter === null || locationsRetryAfter <= 0) return;
    const interval = setInterval(() => {
      setLocationsRetryAfter((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          clearInterval(interval);
          // §38.238 — NO auto-retry here. This countdown is a UI cooldown for
          // the "Konumları yenile" button only.
          //
          // The previous version fired `loadLocations(true)` when the counter
          // hit zero, guarded by a one-shot ref — but `loadLocations` itself
          // reset that ref on entry, so the retry re-armed the guard it was
          // supposed to consume: quota fail → 60s countdown → forced refresh →
          // quota still full → countdown → forever. A settings tab left open
          // became a self-driving force-refresh poller against Google's
          // PROJECT-WIDE quota (1 accounts.list/min shared by every Buaze
          // user), so one idle tab could starve everyone else.
          //
          // Same anti-pattern, same resolution as CLAUDE.md §38.211 on the
          // google-reviews page: on a shared quota, retries are cooperative
          // only in theory — manual intervention only.
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [locationsRetryAfter]);

  const pickerRestaurant = useMemo<PlacesPickerRestaurant>(
    () => ({
      id: restaurant.id,
      name: restaurant.name ?? "",
      city: restaurant.city ?? null,
      address: restaurant.address ?? null,
      googlePlaceId: restaurant.googlePlaceId ?? null,
      googleReviewUrl: restaurant.googleReviewUrl ?? null,
    }),
    [
      restaurant.id,
      restaurant.name,
      restaurant.city,
      restaurant.address,
      restaurant.googlePlaceId,
      restaurant.googleReviewUrl,
    ],
  );
  const linked = resolveRestaurantPlaceId(pickerRestaurant) !== null;
  // A chosen listing is one line; the search opens again only on request.
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => setSearchOpen(false), [restaurant.id]);

  const selectedLocation = status?.selectedLocation ?? null;
  const reviewManagementEnabled = status?.googleReviewManagementEnabled === true;
  // Replying needs the Google account and is not open for every business. The
  // owner sees that half only when there is something to do in it; the admin
  // hub (no `profileHref`) also shows why it is closed.
  const adminView = profileHref === null;
  const showReplies = status !== null && (adminView || (reviewManagementEnabled && status.oauthConfigured));

  const loadStatus = async () => {
    try {
      const res = await fetch(`/api/restaurants/${restaurant.id}/google/business/status`);
      const data = await res.json();
      if (!res.ok) throw new Error("status");
      setStatus(data);
    } catch {
      setStatus(null);
    }
  };

  useEffect(() => {
    void loadStatus();
    // loadStatus is a stable closure capturing restaurant.id; restaurant.id
    // change is the only intentional re-fetch trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurant.id]);

  const connectGoogle = async () => {
    const callbackTarget = returnTo ?? `/${locale}/dashboard/platforms?restaurantId=${restaurant.id}`;
    try {
      const res = await fetch("/api/integrations/google/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ returnTo: callbackTarget }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.url) {
        // The route's `message` is operator wording (it used to name the
        // missing configuration); the owner only ever sees mapped copy.
        setLocationsError(ownerBodyMessage(data, locale, "token-error"));
        return;
      }
      window.location.href = data.url;
    } catch {
      setLocationsError(ownerGoogleMessage("token-error", locale));
    }
  };

  // `force=true` sadece kullanıcı bilinçli "Konumları yenile" butonuna
  // basınca gönderilir. İlk mount + status remount cache'i kullanır →
  // proje-geneli Google quota'sı korunur (CLAUDE.md §5.1).
  const loadLocations = async (force = false) => {
    setLocationsLoading(true);
    setLocationsError(null);
    setLocationsNotice(null);
    setLocationsRetryAfter(null);
    setApiNotProvisioned(false);
    try {
      const url = `/api/restaurants/${restaurant.id}/google/business/locations${
        force ? '?force=true' : ''
      }`;
      const res = await fetch(url);
      const data = await res.json();
      // 429 / throttle fallback path: backend status 200 + stale cache +
      // warning döner. UI sarı banner gösterir (auto-retry YOK, §38.238).
      //
      // §38.238 — `GOOGLE_API_NOT_PROVISIONED` buraya eklendi. Stage 151
      // (§38.231) bu warning'i backend'e ve google-reviews sayfasına
      // eklemişti ama Platform Bağlantıları paneli yalnız RATE_LIMITED /
      // CLIENT_THROTTLED kontrol ediyordu. Sonuç: Google Cloud projesinde
      // "My Business Account Management API" kotası 0 olduğunda (API henüz
      // provision edilmemiş) backend 200 + boş accounts + bu warning
      // dönüyor, panel ise generic başarı dalına düşüp AÇIKLAMASIZ BOŞ bir
      // konum listesi çiziyordu. Owner "Google'a bağlandım ama işletmem
      // çıkmıyor" diyordu — tam olarak kullanıcının bildirdiği durum.
      if (
        res.ok &&
        (data?.warning === 'GOOGLE_RATE_LIMITED' ||
          data?.warning === 'GOOGLE_API_NOT_PROVISIONED' ||
          data?.warning === 'CLIENT_THROTTLED')
      ) {
        // quota=0 KALICI bir durum: beklemek düzeltmez, farklı hesap da
        // düzeltmez (kota proje-geneli). Geri sayım göstermek yanlış sinyal.
        const notProvisioned = data.warning === 'GOOGLE_API_NOT_PROVISIONED';
        setApiNotProvisioned(notProvisioned);
        setLocations(data.locations ?? []);
        // Mapped by the machine `warning`: the route's own `message` is never shown.
        setLocationsNotice(ownerGoogleMessage(data.warning, locale));
        const retryAfter = notProvisioned
          ? null
          : typeof data.retryAfterSeconds === 'number'
            ? data.retryAfterSeconds
            : null;
        setLocationsRetryAfter(retryAfter);
        setStatus((prev) => ({
          googleReviewManagementEnabled: prev?.googleReviewManagementEnabled ?? true,
          placesConfigured: prev?.placesConfigured ?? true,
          oauthConfigured: prev?.oauthConfigured ?? true,
          connected: true,
          selectedLocation: data.selectedLocation ?? prev?.selectedLocation ?? null,
          syncedAt: data.syncedAt ?? prev?.syncedAt ?? null,
        }));
        return;
      }
      if (!res.ok) {
        // 429 ama cache de yok → backend gerçek 429 döner; retry-after parse et.
        if (res.status === 429) {
          const retryHeader = res.headers.get('retry-after');
          const retryAfter = retryHeader ? Number(retryHeader) : null;
          setLocationsError(ownerBodyMessage(data, locale, 'CLIENT_THROTTLED'));
          setLocationsRetryAfter(retryAfter !== null && Number.isFinite(retryAfter) ? retryAfter : null);
          return;
        }
        setLocationsError(
          ownerBodyMessage(
            data,
            locale,
            res.status >= 500 ? 'GOOGLE_API_ERROR' : undefined,
          ),
        );
        return;
      }
      setLocations(data.locations ?? []);
      setStatus((prev) => ({
        googleReviewManagementEnabled: prev?.googleReviewManagementEnabled ?? true,
        placesConfigured: prev?.placesConfigured ?? true,
        oauthConfigured: prev?.oauthConfigured ?? true,
        connected: true,
        selectedLocation: data.selectedLocation ?? prev?.selectedLocation ?? null,
        syncedAt: data.syncedAt ?? prev?.syncedAt ?? null,
      }));
    } catch {
      setLocationsError(ownerGoogleMessage('GOOGLE_NETWORK_ERROR', locale));
    } finally {
      setLocationsLoading(false);
    }
  };

  const selectLocation = async (location: GoogleLocation) => {
    setLocationsError(null);
    try {
      const res = await fetch(`/api/restaurants/${restaurant.id}/google/business/locations/select`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountName: location.accountName,
          locationName: location.locationName,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setLocationsError(ownerBodyMessage(data, locale));
        return;
      }
      setStatus((prev) => ({
        googleReviewManagementEnabled: prev?.googleReviewManagementEnabled ?? true,
        placesConfigured: prev?.placesConfigured ?? true,
        oauthConfigured: prev?.oauthConfigured ?? true,
        connected: true,
        selectedLocation: data?.selectedLocation ?? null,
        syncedAt: prev?.syncedAt ?? null,
      }));
      onGoogleLinkSelected({
        googlePlaceId: data?.restaurant?.googlePlaceId ?? location.placeId,
        googleReviewUrl: data?.restaurant?.googleReviewUrl ?? location.newReviewUri,
        googleEnabled: true,
      });
    } catch {
      setLocationsError(ownerGoogleMessage(null, locale));
    }
  };



  const disconnectGoogle = async () => {
    setLocationsError(null);
    try {
      const res = await fetch(`/api/integrations/google/disconnect`, {
        method: "POST",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setLocationsError(ownerBodyMessage(data, locale));
        return;
      }
      setStatus((prev) => prev ? ({
        ...prev,
        connected: false,
        selectedLocation: null,
      }) : null);
      setLocations([]);
    } catch {
      setLocationsError(ownerGoogleMessage(null, locale));
    }
  };

  return (
    <PlatformCard
      titleId={`google-business-${restaurant.id}`}
      title={isTr ? "Google'daki işletmeniz" : "Your business on Google"}
      description={
        linked
          ? undefined
          : isTr
            ? "Adıyla arayıp seçin; yorum sayfanız kendiliğinden bağlanır."
            : "Search by name and pick it; the review link is connected for you."
      }
    >
      <div className="space-y-5">
        {/* §38 audit Fix #1 — Platform Bağlantıları sekmesi de callback
            returnTo'su; callback success/failure'i burada da görünür. */}
        <GoogleConnectFlashBanner locale={locale} />

        {linked && !searchOpen ? (
          <div>
            <p className="max-w-[62ch] text-[14px] leading-[1.5] text-pn-muted">
              {isTr
                ? "Google kaydınız seçili. Yüksek puandan sonra bu kaydın yorum sayfası açılır."
                : "Your Google listing is selected. Its review page opens after a high rating."}
            </p>
            <div className="-mx-2 mt-1 flex flex-wrap items-center">
              {profileHref && (
                <Link href={profileHref} className={TEXT_ACTION}>
                  {isTr ? "Puanını gör" : "See its rating"}
                </Link>
              )}
              <button type="button" onClick={() => setSearchOpen(true)} className={TEXT_ACTION}>
                {isTr ? "Başka kayıt seç" : "Pick another"}
              </button>
            </div>
          </div>
        ) : (
          <PlacesBusinessPicker
            restaurant={pickerRestaurant}
            restaurants={[pickerRestaurant]}
            locale={locale}
            dirty={dirty}
            // Settings / platform / admin pages never start a billed search on
            // their own — only the Google Reviews page does.
            autoSearch={false}
            autoFocus={searchOpen}
            onSelected={(placeId, _name, result) => {
              setSearchOpen(false);
              onGoogleLinkSelected({
                googlePlaceId: result.restaurant?.googlePlaceId ?? placeId,
                googleReviewUrl: result.restaurant?.googleReviewUrl ?? null,
                googleEnabled: true,
              });
            }}
          />
        )}

        {showReplies && (
        <div className="border-t border-pn-line pt-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h3 className="text-[15px] font-medium leading-6 text-pn-ink">
                {isTr ? "Google yorumlarını yanıtlama" : "Replying to Google reviews"}
              </h3>
              <p className="mt-1 max-w-[62ch] text-[14px] leading-[1.5] text-pn-muted">
                {isTr
                  ? "Yorumları buradan okuyup yanıtlamak için işletmenin Google hesabıyla bağlanın. Hesap, Google İşletme Profili'nin sahibi ya da yöneticisi olmalı."
                  : "Connect the business's Google account to read and answer reviews here. It must be an owner or manager of the Google Business Profile."}
              </p>
            </div>
            {reviewManagementEnabled && status?.connected ? (
              <span className="shrink-0 text-[14px] text-pn-positive">
                {isTr ? "Bağlı" : "Connected"}
              </span>
            ) : null}
          </div>

          {!reviewManagementEnabled && (
            <div className="mt-4">
              <AlertBanner kind="warn">
                {isTr
                  ? `${ownerGoogleMessage("reply_plan_off", locale)} Yorum bağlantısı çalışmaya devam eder.`
                  : `${ownerGoogleMessage("reply_plan_off", locale)} The review link keeps working.`}
              </AlertBanner>
            </div>
          )}

          {reviewManagementEnabled && !status?.oauthConfigured && (
            <div className="mt-4">
              <AlertBanner kind="warn">
                {ownerGoogleMessage("reply_feature_off", locale)}
              </AlertBanner>
            </div>
          )}

          {reviewManagementEnabled && status?.oauthConfigured && !status.connected && (
            <button
              type="button"
              className="bz-btn-primary mt-4"
              onClick={connectGoogle}
            >
              {isTr ? "Google hesabını bağla" : "Connect Google account"}
            </button>
          )}

          {reviewManagementEnabled && status?.connected && (
            <div className="mt-4 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 text-[14px] text-pn-ink">
                    {selectedLocation
                      ? `${isTr ? "Seçili konum:" : "Selected location:"} ${selectedLocation.title}`
                      : isTr
                        ? "Henüz Google İşletme Profili konumu seçilmedi."
                        : "No Google Business location selected yet."}
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    className="bz-btn text-pn-negative"
                    onClick={disconnectGoogle}
                  >
                    {isTr ? "Bağlantıyı kes" : "Disconnect"}
                  </button>
                  <button
                    type="button"
                    className="bz-btn"
                    onClick={() => loadLocations(true)}
                    disabled={locationsLoading || (locationsRetryAfter !== null && locationsRetryAfter > 0)}
                    title={
                      status?.syncedAt
                        ? `${isTr ? 'Son senkron' : 'Last sync'}: ${formatRelativeTime(status.syncedAt, locale, Date.now())}`
                        : undefined
                    }
                  >
                    {locationsRetryAfter !== null && locationsRetryAfter > 0
                      ? isTr ? `${locationsRetryAfter} sn` : `${locationsRetryAfter}s`
                      : isTr
                        ? "Konumları yenile"
                        : "Refresh locations"}
                  </button>
                </div>
              </div>

              {locationsError && <AlertBanner kind="danger">{locationsError}</AlertBanner>}
              {locationsNotice && !locationsError && (
                // §38.238 — quota=0 kalıcı bir yapılandırma durumu, owner'ın
                // düzeltebileceği bir uyarı değil: sarı "warn" yerine nötr
                // "info" ton. Geçici kota/throttle warn olarak kalır.
                <AlertBanner
                  kind={apiNotProvisioned ? 'info' : 'warn'}
                  onDismiss={() => setLocationsNotice(null)}
                >
                  {locationsNotice}
                </AlertBanner>
              )}

              {/* §38.238 — boş konum listesi için açık bir empty state.
                  Önceden hem sync satırı hem grid `locations.length > 0`
                  koşuluna bağlıydı ve 0 konumda hiçbir şey render
                  edilmiyordu: owner Google'a bağlanıyor, ekranda hiçbir
                  şey görmüyor ve neden olduğunu anlayamıyordu. */}
              {!locationsLoading && locations.length === 0 && !locationsError && (
                <div>
                  <p className="text-[15px] font-medium text-pn-ink">
                    {isTr ? 'Konum bulunamadı' : 'No locations found'}
                  </p>
                  <p className="mt-1 max-w-[62ch] text-[14px] leading-[1.5] text-pn-muted">
                    {apiNotProvisioned
                      ? ownerGoogleMessage('reply_connected_not_provisioned', locale)
                      : isTr
                        ? 'Bu Google hesabında yönettiğiniz bir İşletme Profili görünmüyor. İşletmeniz başka bir Google hesabındaysa o hesapla bağlanın.'
                        : "This Google account does not manage a Business Profile we can see. If your business is on another Google account, connect with that one."}
                  </p>
                </div>
              )}

              {locations.length > 0 && status?.syncedAt && (
                <div className="flex flex-wrap items-center gap-2 text-[13px] text-pn-muted">
                  {isTr ? 'Son senkron' : 'Last sync'}: {formatRelativeTime(status.syncedAt, locale, Date.now())}
                </div>
              )}

              {locations.length > 0 && (
                <ul className="pn-list">
                  {locations.map((location) => (
                    <li key={`${location.accountName}:${location.locationName}`}>
                      <button
                        type="button"
                        onClick={() => selectLocation(location)}
                        className="pn-list-row w-[calc(100%+24px)] text-left"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-medium text-pn-ink">{location.title}</span>
                          {location.address && (
                            <span className="mt-0.5 block text-[13px] text-pn-muted">{location.address}</span>
                          )}
                        </span>
                        <span className="shrink-0 text-[14px] text-pn-ink underline underline-offset-4">{isTr ? "Seç" : "Pick"}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {selectedLocation && (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="max-w-[62ch] text-[14px] leading-[1.5] text-pn-muted">
                    {isTr
                      ? "Konumunuz bağlı. Google yorumlarını Yorumlar sayfasından okuyup yanıtlarsınız."
                      : "Your location is connected. Read and answer Google reviews on the Reviews page."}
                  </p>
                  <a
                    href={`/${locale}/dashboard/google-reviews?restaurantId=${restaurant.id}`}
                    className="bz-btn-primary shrink-0"
                  >
                    {isTr ? "Google yorumlarını aç" : "Open Google reviews"}
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
        )}
      </div>
    </PlatformCard>
  );
}

export default GoogleBusinessIntegrationPanel;
