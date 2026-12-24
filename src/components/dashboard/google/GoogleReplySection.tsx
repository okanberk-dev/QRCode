'use client';

// The optional "reply on Google" region of the Google Reviews page (Google
// Business Profile sign-in → locations → reviews → AI draft → public reply).
//
// Moved out of page.tsx unchanged in behaviour: it is mounted with
// `key={restaurantId}`, so switching business remounts it and every piece of
// state below starts fresh (no manual resets). It tells the page two things
// through `onReplyState` — whether its first status request has settled and
// whether the reply feature is fully set up — because the Places profile card
// above it must not flip between its full and one-line forms while the reply
// region reloads (see PlacesProfileSection).

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertBanner, useConfirmDialog } from '@/components/ui';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import type { Locale } from '@/lib/translations';
import { GoogleReviewsInbox } from '@/components/dashboard/google/inbox/GoogleReviewsInbox';
import type { InboxPage } from '@/components/dashboard/google/inbox/inbox-client';
import { ownerBodyMessage, ownerBodyMessageOr } from '@/components/dashboard/google/places-client';
import type { GoogleReplyAvailability } from '@/lib/google-places';
import { ownerGoogleMessage } from '@/lib/google-owner-copy';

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

interface GoogleBusinessAccountLite {
  name: string;
  accountName: string | null;
  type: string | null;
  role: string | null;
}

interface GoogleStatus {
  googleReviewManagementEnabled: boolean;
  googleAiEnabled: boolean;
  placesConfigured: boolean;
  oauthConfigured: boolean;
  connected: boolean;
  selectedLocation: GoogleLocation | null;
  syncedAt: string | null;
  /**
   * Platform-level state of the optional reply feature. Missing (older
   * server) is treated as `available`.
   */
  replyAvailability?: GoogleReplyAvailability;
  /** §53 — connection health (client changed / grant revoked). */
  connectionState?: 'not_connected' | 'connected' | 'reconnect_required' | 'broken';
}

/** "az önce", "5 dk önce": when the list of locations was last read. */
function sinceText(iso: string, isTr: boolean): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const min = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (min < 1) return isTr ? 'az önce' : 'just now';
  if (min < 60) return isTr ? `${min} dk önce` : `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return isTr ? `${hr} sa önce` : `${hr} h ago`;
  return isTr ? `${Math.floor(hr / 24)} gün önce` : `${Math.floor(hr / 24)} d ago`;
}

/**
 * The card of the reply feature while it is not fully set up: one title, one
 * sentence, the next step. It always sits UNDER the Places profile and never
 * gates it. Once everything is set up the reviews themselves take its place.
 */
function SetupCard({ title, text, tone, children }: { title: string; text?: ReactNode; tone?: 'danger'; children?: ReactNode }) {
  return (
    <section
      id="google-reply"
      aria-labelledby="google-reply-title"
      tabIndex={-1}
      className="bz-card scroll-mt-24 p-5 focus:outline-none sm:p-6"
    >
      <h2 id="google-reply-title" className="pn-card-title text-pn-ink">
        {title}
      </h2>
      {text && (
        <p
          role={tone === 'danger' ? 'alert' : undefined}
          className={`mt-1.5 max-w-[68ch] text-[14px] leading-[1.6] ${tone === 'danger' ? 'text-pn-negative' : 'text-pn-muted'}`}
        >
          {text}
        </p>
      )}
      {children}
    </section>
  );
}

export interface GoogleReplySectionProps {
  restaurantId: string;
  /** Name of the business, for the quick-reply templates and review cards. */
  restaurantName: string;
  locale: Locale;
  /** Reports the status of the reply feature to the page (see file header). */
  onReplyState: (restaurantId: string, state: { settled: boolean; active: boolean; offered: boolean }) => void;
  /** Server-known: false for a read-only team member. */
  canWrite?: boolean;
  /** Google Maps profile, shown inside the inbox's "Analiz" (§54). */
  profileSlot?: ReactNode;
  /**
   * Status and first inbox page prepared on the server for this business
   * (§56). With it the section shows the inbox without any request.
   */
  initialData?: { status: unknown; inbox: InboxPage | null } | null;
  /**
   * Page the Google sign-in returns to (without the query), e.g.
   * `/tr/dashboard/google-profile`. Default: the Yorumlar → Google page.
   */
  returnPath?: string;
  /** Show the snapshot health score inside the inbox "Analiz" (off on the profile page). */
  showHealthCard?: boolean;
  /** Places in the page's head for the inbox's state line and "…" menu. */
  headState?: HTMLElement | null;
  headMenu?: HTMLElement | null;
}

export function GoogleReplySection({
  restaurantId,
  restaurantName,
  locale,
  onReplyState,
  canWrite,
  profileSlot,
  initialData,
  returnPath,
  showHealthCard = true,
  headState,
  headMenu,
}: GoogleReplySectionProps) {
  const isTr = locale === 'tr';
  const activeRestaurantId: string = restaurantId;

  const serverStatus = (initialData?.status as GoogleStatus | undefined) ?? null;
  const [status, setStatus] = useState<GoogleStatus | null>(serverStatus);
  const [statusLoading, setStatusLoading] = useState(false);
  const [checkedRestaurantId, setCheckedRestaurantId] = useState<string | null>(serverStatus ? restaurantId : null);
  const [reviewsError, setReviewsError] = useState<string | null>(null);
  // The Places section (rating, checklist, sample reviews) is independent of
  // the reply region below it. It only needs to know two things about the
  // reply feature, and both must stay stable while the region reloads (a
  // "refresh reviews" must not flip the profile card between its full and
  // one-line forms):
  //   - `statusSettledFor`: the business whose FIRST status request finished
  //     (success or failure);
  //   - `replyActive`: the reply feature is fully set up (plan on, signed in,
  //     location chosen).
  const [statusSettledFor, setStatusSettledFor] = useState<string | null>(serverStatus ? restaurantId : null);
  const [replyActive, setReplyActive] = useState(
    Boolean(serverStatus?.googleReviewManagementEnabled && serverStatus?.connected && serverStatus?.selectedLocation),
  );
  // Newest status request wins: a slow response for the business the owner
  // just left must never overwrite the one now on screen.
  const statusSeqRef = useRef(0);
  // Inline OAuth + location selection — Platform Bağlantıları sayfasına
  // yönlendirmek yerine kullanıcı bu sayfadan direkt bağlanır + konum seçer.
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  // Google Business Profile hesabı (account) listesi — kullanıcının "Business
  // Profile" sahibi olup olmadığını UI'da ayırt etmek için. Boş array =
  // Google ile login oldu ama henüz işletme profili açmamış demektir.
  const [inlineAccounts, setInlineAccounts] = useState<GoogleBusinessAccountLite[]>([]);
  const [accountsLoaded, setAccountsLoaded] = useState(false);
  const [inlineLocations, setInlineLocations] = useState<GoogleLocation[]>([]);
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [locationRetryAfter, setLocationRetryAfter] = useState<number | null>(null);
  const [inlineLocationsSyncedAt, setInlineLocationsSyncedAt] = useState<string | null>(null);
  // §38.231 — Google projesinde Business Profile API quota=0 (henüz
  // provision edilmemiş) ise backend `warning: 'GOOGLE_API_NOT_PROVISIONED'`
  // döner. Bu KALICI durum: owner farklı hesap denese de çözülmez (quota
  // proje-geneli). UI "farklı hesapla bağlan" yanıltıcı CTA'sını gizler,
  // owner'a doğru bağlı olduğunu + ek işlem gerekmediğini söyler.
  const [apiNotProvisioned, setApiNotProvisioned] = useState(false);
  // §38.211 — Auto-retry tamamen kaldırıldı (shared API quota
  // anti-pattern). Eski state'ler (autoRetryFiredRef, autoRetryAttemptRef,
  // MAX_AUTO_RETRY_ATTEMPTS, hasAutoRetried) silindi — quota fail
  // durumunda owner sandwich card (§38.208) ile direkt manuel
  // intervention seçenekleri görüyor. Countdown UI sadece "Yenile" buton
  // disable amaçlı (locationRetryAfter state korunur, tick decrement
  // yapar ama retry tetiği yok).
  // §38.206 — Smart "Bu hesapla devam et" akışı. Kullanıcı empty state'te
  // "Bu Google hesabıyla devam et" tıkladıysa flag set edilir; loadInlineLocations
  // force=true ile fresh accounts fetch atılır. Hâlâ accounts boş dönerse
  // "Bu hesapta gerçekten Business Profile yok" mesajı + buton disabled olur
  // ve user "Farklı hesapla bağlan" akışına yönlendirilir. State sayfa
  // unmount / restoran değişikliğinde sıfırlanır (sonraki restoran için
  // fresh state).
  const [hasAttemptedSameAccount, setHasAttemptedSameAccount] = useState(false);
  const [savingLocation, setSavingLocation] = useState<string | null>(null);
  // Refresh token revoke / expired durumlarda "Yeniden Bağla" CTA flag'i.
  // setLocationError ile birlikte set edilir; AlertBanner altında buton görünür.
  const [needsReconnect, setNeedsReconnect] = useState(false);
  // §54 — a send / sync in the inbox said the Google connection must be renewed.
  const [connectionProblem, setConnectionProblem] = useState(false);

  const loadStatusAndReviews = async (restaurantId: string) => {
    const seq = ++statusSeqRef.current;
    const current = () => seq === statusSeqRef.current;
    setStatusLoading(true);
    setStatus(null);
    setCheckedRestaurantId(null);
    setReviewsError(null);

    try {
      const res = await fetch(`/api/restaurants/${restaurantId}/google/business/status`);
      const data = await res.json().catch(() => null);
      if (!current()) return;
      if (!res.ok || !data) {
        setReviewsError(ownerBodyMessage(data, locale));
        setStatusSettledFor(restaurantId);
        return;
      }
      setStatus(data);
      setCheckedRestaurantId(restaurantId);
      const replyReady = Boolean(
        data.googleReviewManagementEnabled && data.connected && data.selectedLocation,
      );
      setReplyActive(replyReady);
      setStatusSettledFor(restaurantId);

    } catch {
      if (!current()) return;
      setReviewsError(ownerGoogleMessage('GOOGLE_NETWORK_ERROR', locale));
      setStatusSettledFor(restaurantId);
    } finally {
      if (current()) setStatusLoading(false);
    }
  };

  // The page mounts this component once per business (`key`), so every piece
  // of state above already starts fresh — just load the status. The ref keeps
  // the React StrictMode double effect (next dev) from sending it twice.
  // A status prepared on the server (§56) needs no request.
  const loadStartedRef = useRef(Boolean(serverStatus));
  useEffect(() => {
    if (loadStartedRef.current) return;
    loadStartedRef.current = true;
    void loadStatusAndReviews(restaurantId);
    // Mount-only (see above).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // OAuth start — Google'a yönlendirir, callback sonrası bu sayfaya geri
  // döner (Platform Bağlantıları'na atmıyor). returnTo URL'inde aktif
  // restaurant ID korunur — kullanıcı bağlandıktan sonra aynı işletme
  // scope'unda kalır.
  const connectGoogleInline = async () => {
    if (!activeRestaurantId || connecting) return;
    setConnecting(true);
    setConnectError(null);
    // Reauth flow'unda eski location error/notice/needsReconnect state'lerini
    // de temizle — OAuth redirect başarılı olunca callback geri dönecek,
    // taze state ile başlasın.
    setLocationError(null);
    setLocationNotice(null);
    setNeedsReconnect(false);
    setLocationRetryAfter(null);
    try {
      const returnTo = `${returnPath ?? `/${locale}/dashboard/google-reviews`}?restaurantId=${encodeURIComponent(activeRestaurantId)}`;
      const res = await fetch('/api/integrations/google/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ returnTo }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.url) {
        // Backend `message` is operator wording (it used to name the missing
        // configuration) — never show it to the owner. Map by machine code.
        if (data?.configured === false || data?.error === 'missing_google_client_id') {
          setConnectError(ownerGoogleMessage('missing_google_client_id', locale));
        } else if (res.status === 401) {
          setConnectError(ownerGoogleMessage('UNAUTHORIZED', locale));
        } else {
          setConnectError(ownerGoogleMessage('token-error', locale));
        }
        return;
      }
      window.location.href = data.url;
    } catch {
      setConnectError(ownerGoogleMessage('GOOGLE_NETWORK_ERROR', locale));
    } finally {
      setConnecting(false);
    }
  };

  // Google Business Profile location'larını çek. 429 stale cache fallback'i
  // mevcut backend tarafında (CLAUDE.md §40.1 graceful degrade) — UI sarı
  // banner + retry-after countdown gösterir. `force=true` sadece kullanıcı
  // bilinçli "Konumları yenile" butonuna basınca gönderilir; otomatik
  // mount fetch'i cache'i kullanır (CLAUDE.md §5.1 quota strategy).
  const loadInlineLocations = async (force = false, _opts: { resetAutoRetry?: boolean } = {}) => {
    if (!activeRestaurantId) return;
    setLoadingLocations(true);
    setLocationError(null);
    setLocationNotice(null);
    setLocationRetryAfter(null);
    setNeedsReconnect(false);
    setApiNotProvisioned(false);
    // §38.211 — Auto-retry KALDIRILDI (shared API quota anti-pattern,
    // §40.4). resetAutoRetry opt is no-op (signature korunuyor backwards-
    // compat için, ileride state geri eklenirse caller'lar değişmesin).
    // `force` parametresi yine manuel button click vs otomatik
    // remount ayırt eder — backend cache TTL strategy buna güveniyor.
    try {
      const url = `/api/restaurants/${activeRestaurantId}/google/business/locations${
        force ? '?force=true' : ''
      }`;
      const res = await fetch(url);
      const data = await res.json();
      if (
        res.ok &&
        (data?.warning === 'GOOGLE_RATE_LIMITED' ||
          data?.warning === 'GOOGLE_API_NOT_PROVISIONED' ||
          data?.warning === 'CLIENT_THROTTLED')
      ) {
        // §38.231 — quota=0 (provision edilmemiş) KALICI durum. "Farklı
        // hesap" yanıltıcı + "60s sonra dene" countdown yanlış sinyal
        // (kalıcı, bekleyince düzelmez). Geçici quota/throttle'dan ayır.
        const notProvisioned = data.warning === 'GOOGLE_API_NOT_PROVISIONED';
        setApiNotProvisioned(notProvisioned);
        setInlineLocations(data.locations ?? []);
        setInlineAccounts(Array.isArray(data.accounts) ? data.accounts : []);
        setAccountsLoaded(true);
        setInlineLocationsSyncedAt(typeof data.syncedAt === 'string' ? data.syncedAt : null);
        // Mapped by the machine `warning`: the route's own `message` is never
        // shown. A busy Google gets the "try Refresh in a few minutes" wording
        // because this page has that button.
        setLocationNotice(
          ownerGoogleMessage(data.warning === 'GOOGLE_RATE_LIMITED' ? 'reply_busy' : data.warning, locale),
        );
        // §38.211 — UI-side cooldown only (auto-retry kaldırıldı).
        // Backend artık `retryAfterSeconds` göndermiyor (§38.211 backend
        // fix). Frontend manuel "Yenile" mash önleyici için 60s countdown
        // başlatır — bu sadece buton disable + display amaçlı, hiçbir
        // retry tetiği YOK. Sandwich card (§38.208) owner'a "Farklı
        // hesapla bağlan" alternatifini hemen sunuyor.
        // §38.231 — not-provisioned ise countdown YOK (kalıcı durum).
        if (!notProvisioned) setLocationRetryAfter(60);
        return;
      }
      if (!res.ok) {
        if (res.status === 429) {
          // §38.211 — Hard 429 sadece rate-limit (CLIENT_THROTTLED) için
          // tetiklenir; Google quota fail (§38.211 backend fix) artık
          // 200 + warning paterniyle dönüyor (yukarıdaki branch).
          // Backend rate-limit retry-after header gönderir ama auto-retry
          // YOK — owner manuel "Yenile" cooldown'unu bekler. setLocationRetryAfter
          // çağrılmaz → countdown UI tetiklenmez.
          setLocationError(ownerBodyMessage(data, locale, 'CLIENT_THROTTLED'));
          return;
        }
        if (res.status === 401 || data?.code === 'GOOGLE_REAUTH_REQUIRED' || data?.requiresReauth) {
          // Refresh token süresi doldu / Google revoke etti. Owner için
          // net mesaj + Yeniden Bağla CTA.
          setLocationError(ownerGoogleMessage('GOOGLE_REAUTH_REQUIRED', locale));
          setNeedsReconnect(true);
          return;
        }
        if (data?.code === 'GOOGLE_NOT_CONNECTED') {
          // İlk OAuth henüz yapılmamış / disconnect olmuş.
          setLocationError(ownerGoogleMessage('GOOGLE_NOT_CONNECTED', locale));
          return;
        }
        setLocationError(ownerBodyMessage(data, locale));
        return;
      }
      setInlineLocations(data.locations ?? []);
      setInlineAccounts(Array.isArray(data.accounts) ? data.accounts : []);
      setAccountsLoaded(true);
      setInlineLocationsSyncedAt(typeof data.syncedAt === 'string' ? data.syncedAt : null);
    } catch {
      setLocationError(ownerGoogleMessage('GOOGLE_NETWORK_ERROR', locale));
    } finally {
      setLoadingLocations(false);
    }
  };

  // Location seç → backend `googlePlaceId` + `googleReviewUrl` kaydeder,
  // status reload eder, otomatik review listesi gelir.
  const selectInlineLocation = async (location: GoogleLocation) => {
    if (!activeRestaurantId || savingLocation) return;
    setSavingLocation(`${location.accountName}:${location.locationName}`);
    setLocationError(null);
    try {
      const res = await fetch(`/api/restaurants/${activeRestaurantId}/google/business/locations/select`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountName: location.accountName,
          locationName: location.locationName,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setLocationError(
          ownerBodyMessageOr(
            data,
            locale,
            isTr ? 'Konum kaydedilemedi. Biraz sonra yeniden deneyin.' : "Couldn't save the location. Please try again shortly.",
          ),
        );
        return;
      }
      // Status + reviews otomatik yüklensin
      void loadStatusAndReviews(activeRestaurantId);
    } catch {
      setLocationError(ownerGoogleMessage('GOOGLE_NETWORK_ERROR', locale));
    } finally {
      setSavingLocation(null);
    }
  };

  // Connected ama location seçilmedi → otomatik locations çek.
  useEffect(() => {
    if (
      status?.connected &&
      // Admin switch off → the locations endpoint only returns
      // GOOGLE_REVIEW_MANAGEMENT_DISABLED (and the page shows the
      // "not enabled" state instead), so do not fire it.
      status.googleReviewManagementEnabled &&
      // Replying is not open for this account yet: the answer could only be no.
      (status.replyAvailability ?? 'available') === 'available' &&
      !status.selectedLocation &&
      activeRestaurantId &&
      inlineLocations.length === 0 &&
      !loadingLocations
    ) {
      // §38.207 — Restaurant change / status update = fresh context,
      // auto-retry flag'i resetlenebilir (yeni quota window olabilir).
      void loadInlineLocations(false, { resetAutoRetry: true });
    }
    // Deliberately not depending on loadInlineLocations / loadingLocations
    // to avoid re-run loop after fetch completes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status?.connected, status?.googleReviewManagementEnabled, status?.selectedLocation, activeRestaurantId]);

  // §38.211 — Auto-retry KALDIRILDI (anti-pattern for shared API quota).
  // Google quota proje-geneli (1 req/min/proje, §5.1.1): TÜM Buaze
  // kullanıcıları aynı kotayı paylaşır. Eski auto-retry her client'ın
  // retry'ı quota'yı tekrar tüketiyordu → hep birlikte 429 alırlardı →
  // sonsuz döngü. §38.207 auto-retry self-loop fix + §38.209 exponential
  // backoff yumuşatıcıydı ama temel sorunu çözmüyordu çünkü farklı
  // client'lar aynı window içinde retry tetikliyordu.
  //
  // Yeni paterni — manuel intervention only:
  //   - Countdown UI sadece "Yenile" buton disable + display amaçlı
  //   - Tick'ler decrement yapar; 0'a ulaştığında HİÇBİR retry tetiği yok
  //   - Owner sandwich card (§38.208) ile "Farklı hesapla bağlan"
  //     alternatifini direkt görür, veya 60s cooldown sonrası manuel
  //     "Yenile" tıklayabilir
  //
  // Eski auto-retry state'leri (autoRetryFiredRef, autoRetryAttemptRef,
  // MAX_AUTO_RETRY_ATTEMPTS, hasAutoRetried) tamamen silindi — drift
  // kaynağıydı.
  useEffect(() => {
    if (locationRetryAfter === null || locationRetryAfter <= 0) return;
    const interval = setInterval(() => {
      setLocationRetryAfter((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [locationRetryAfter]);

  const statusIsReady = Boolean(
    activeRestaurantId && checkedRestaurantId === activeRestaurantId && status,
  );
  // Guards ONLY the reply region (one flat row). The Places section above it
  // never waits for the Google sign-in status or the review waterfall.
  const shouldShowStatusLoading =
    statusLoading || Boolean(activeRestaurantId && !statusIsReady && !reviewsError);

  // Platform-level state of the optional reply sign-in. Missing (older
  // server) counts as available.
  const replyAvailability: GoogleReplyAvailability = status?.replyAvailability ?? 'available';
  // Disconnect asks first (the reviews list disappears until the owner signs
  // in again). Accessible dialog instead of the native `confirm()`.
  const [disconnectDialog, askConfirm] = useConfirmDialog();
  const disconnectGoogle = () =>
    askConfirm({
      title: isTr ? 'Google bağlantısı kesilsin mi?' : 'Disconnect Google?',
      body: isTr
        ? 'Google hesap bağlantısı kesilecek. Yorumları burada görmek için yeniden bağlamanız gerekir.'
        : 'Your Google account will be disconnected. Connect again to see your reviews here.',
      confirmLabel: isTr ? 'Bağlantıyı kes' : 'Disconnect',
      cancelLabel: isTr ? 'Vazgeç' : 'Cancel',
      variant: 'danger',
      onConfirm: async () => {
        try {
          const res = await fetch('/api/integrations/google/disconnect', { method: 'POST' });
          if (res.ok) {
            if (activeRestaurantId) void loadStatusAndReviews(activeRestaurantId);
            return;
          }
        } catch {
          /* falls through to the message below */
        }
        setReviewsError(isTr ? 'Bağlantı kesilemedi. Yeniden deneyin.' : "Couldn't disconnect. Please try again.");
      },
    });

  // The reply feature can actually be used for this business (plan on, not
  // closed for the workspace, sign-in configured or already connected). The
  // Places card hides its "reply on Google" link otherwise.
  const replyOffered = Boolean(
    status &&
      status.googleReviewManagementEnabled &&
      (status.replyAvailability ?? 'available') === 'available' &&
      (status.connected || status.oauthConfigured),
  );

  // Tell the page what is going on here (stable across re-renders).
  const onReplyStateRef = useRef(onReplyState);
  useEffect(() => {
    onReplyStateRef.current = onReplyState;
  }, [onReplyState]);
  useEffect(() => {
    onReplyStateRef.current(restaurantId, {
      settled: statusSettledFor === restaurantId,
      active: replyActive,
      offered: replyOffered,
    });
  }, [restaurantId, statusSettledFor, replyActive, replyOffered]);

  const reload = () => void loadInlineLocations(true, { resetAutoRetry: true });
  const waiting = locationRetryAfter !== null && locationRetryAfter > 0;
  /** Sign in with another Google account: the picker shows every time. */
  const switchAccount = async () => {
    try {
      await fetch('/api/integrations/google/disconnect', { method: 'POST' });
    } catch {
      // best-effort: the new sign-in replaces the connection anyway
    }
    setHasAttemptedSameAccount(false);
    await connectGoogleInline();
  };

  const reloadButton = (
    <button
      type="button"
      onClick={reload}
      disabled={loadingLocations || waiting}
      aria-busy={loadingLocations || undefined}
      className="bz-btn"
    >
      {isTr ? 'Yenile' : 'Refresh'}
      {waiting && ` (${locationRetryAfter} ${isTr ? 'sn' : 's'})`}
    </button>
  );
  const switchButton = (cls: string) => (
    <button
      type="button"
      onClick={() => void switchAccount()}
      disabled={connecting}
      aria-busy={connecting || undefined}
      className={cls}
    >
      {isTr ? 'Farklı Google hesabıyla bağlan' : 'Connect with a different account'}
    </button>
  );
  const buttons = 'mt-4 flex flex-wrap items-center gap-2';

  const replyTitle = isTr ? "Yorumlara Google'dan yanıt verin" : 'Reply to reviews on Google';
  const pickTitle = isTr ? "Google'daki konumunuzu seçin" : 'Pick your location on Google';
  const connectionBroken = Boolean(
    status?.connected &&
      replyAvailability !== 'coming_soon' &&
      (connectionProblem || status.connectionState === 'reconnect_required' || status.connectionState === 'broken'),
  );
  const brokenText = ownerGoogleMessage(
    status?.connectionState === 'reconnect_required' ? 'reply_reconnect_client_changed' : 'reply_connection_broken',
    locale,
  );
  const reconnectButton = (
    <button
      type="button"
      className="bz-btn-primary"
      disabled={connecting}
      aria-busy={connecting || undefined}
      onClick={() => void connectGoogleInline()}
    >
      {isTr ? 'Yeniden bağla' : 'Reconnect'}
    </button>
  );

  let body: ReactNode;
  if (shouldShowStatusLoading) {
    body = (
      <SetupCard title={replyTitle}>
        <div className="mt-2 space-y-4" aria-busy="true">
          <SkBox className="h-4 w-full max-w-xl" />
          <SkBox className="h-11 w-48 rounded-full" />
        </div>
      </SetupCard>
    );
  } else if (reviewsError && !statusIsReady) {
    body = (
      <SetupCard title={replyTitle} text={reviewsError} tone="danger">
        <button
          type="button"
          className="bz-btn mt-4"
          onClick={() => activeRestaurantId && void loadStatusAndReviews(activeRestaurantId)}
        >
          {isTr ? 'Yeniden dene' : 'Try again'}
        </button>
      </SetupCard>
    );
  } else if (status && replyAvailability !== 'available' && !status.selectedLocation) {
    // Platform level (Google has not opened reply access for Buaze or for this
    // account): one sentence and NO button. A sign-in would only end here.
    body = (
      <SetupCard
        title={replyTitle}
        text={ownerGoogleMessage(
          replyAvailability === 'coming_soon' ? 'reply_coming_soon' : 'reply_unavailable',
          locale,
        )}
      />
    );
  } else if (status && !status.googleReviewManagementEnabled) {
    // Admin master switch off (Restaurant.googleReviewManagementEnabled,
    // CLAUDE.md §5.1 / §5.2). The Google review link used by QR redirects and
    // the Places profile above are independent of it.
    body = (
      <SetupCard title={replyTitle} text={ownerGoogleMessage('reply_plan_off', locale)}>
        <a href="mailto:support@buaze.com" className="bz-btn mt-4">
          {ownerGoogleMessage('reply_plan_off_cta', locale)}
        </a>
      </SetupCard>
    );
  } else if (status && !status.connected && !status.oauthConfigured) {
    // Google sign-in is not configured on this deployment.
    body = <SetupCard title={replyTitle} text={ownerGoogleMessage('reply_feature_off', locale)} />;
  } else if (!status?.connected) {
    // Not connected, reply access available: the one sign-in button.
    body = (
      <SetupCard
        title={replyTitle}
        text={
          isTr
            ? 'Google hesabınızı bağlayın; bütün yorumlarınız burada tek listede durur, AI taslağıyla yanıtlarsınız.'
            : 'Connect your Google account: every review stands here in one list and you reply with an AI draft.'
        }
      >
        <button
          type="button"
          onClick={connectGoogleInline}
          disabled={connecting}
          aria-busy={connecting || undefined}
          className="bz-btn-primary mt-4"
        >
          {isTr ? 'Google hesabını bağla' : 'Connect Google account'}
        </button>
        {connectError && (
          <p role="alert" className="mt-3 text-[14px] text-pn-negative">
            {connectError}
          </p>
        )}
      </SetupCard>
    );
  } else if (!status.selectedLocation) {
    // Signed in, the Business Profile location is not chosen yet.
    if (locationError) {
      body = (
        <SetupCard title={pickTitle} text={locationError} tone="danger">
          <div className={buttons}>{needsReconnect ? reconnectButton : reloadButton}</div>
        </SetupCard>
      );
    } else if (connectionBroken) {
      body = (
        <SetupCard title={pickTitle} text={brokenText}>
          <div className={buttons}>{reconnectButton}</div>
        </SetupCard>
      );
    } else if (loadingLocations && inlineLocations.length === 0) {
      body = (
        <SetupCard title={pickTitle}>
          <div className="mt-3 space-y-5" aria-hidden="true">
            <SkBox className="h-9 w-full max-w-md" />
            <SkBox className="h-9 w-full max-w-sm" />
          </div>
          <p role="status" className="sr-only">
            {isTr ? 'Konumlar yükleniyor' : 'Loading locations'}
          </p>
        </SetupCard>
      );
    } else if (inlineLocations.length > 0) {
      body = (
        <SetupCard
          title={pickTitle}
          text={
            locationNotice ??
            (isTr ? 'Yorumlarını burada görmek istediğiniz konum.' : 'The one whose reviews you want to see here.')
          }
        >
          <ul className="pn-list mt-2">
            {inlineLocations.map((location) => {
              const key = `${location.accountName}:${location.locationName}`;
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => void selectInlineLocation(location)}
                    disabled={Boolean(savingLocation)}
                    aria-busy={savingLocation === key || undefined}
                    className="pn-list-row w-[calc(100%+24px)] text-left disabled:opacity-60"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium text-pn-ink">{location.title}</span>
                      {location.address && (
                        <span className="block truncate text-[14px] text-pn-muted">{location.address}</span>
                      )}
                    </span>
                    <span className="shrink-0 text-[14px] text-pn-ink underline underline-offset-4">
                      {isTr ? 'Seç' : 'Pick'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className={buttons}>
            {reloadButton}
            {inlineLocationsSyncedAt && (
              <span className="text-[13px] text-pn-muted">
                {isTr ? 'Liste ' : 'List read '}
                {sinceText(inlineLocationsSyncedAt, isTr)}
                {isTr ? ' alındı' : ''}
              </span>
            )}
          </div>
        </SetupCard>
      );
    } else if (locationNotice) {
      // Google is busy, or has not opened reply access yet. A different
      // account helps only in the first case (the limit is shared, §38.231).
      body = (
        <SetupCard title={pickTitle} text={locationNotice}>
          {!apiNotProvisioned && (
            <div className={buttons}>
              {reloadButton}
              {switchButton('bz-btn')}
            </div>
          )}
        </SetupCard>
      );
    } else if (accountsLoaded && inlineAccounts.length > 0) {
      body = (
        <SetupCard
          title={isTr ? 'Profilinizde henüz konum yok' : 'No location in your profile yet'}
          text={
            isTr
              ? "Google'da işletmenizin konumunu ekleyip doğrulayın, sonra listeyi yenileyin."
              : 'Add and verify your location on Google, then refresh the list.'
          }
        >
          <div className={buttons}>
            <a
              href="https://business.google.com/locations"
              target="_blank"
              rel="noopener noreferrer"
              className="bz-btn-primary"
            >
              {isTr ? "Google'da konum ekle" : 'Add a location on Google'}
            </a>
            {reloadButton}
          </div>
        </SetupCard>
      );
    } else if (accountsLoaded) {
      // Signed in with an account that owns no Business Profile. Most owners
      // sign up with a personal account while the profile belongs to another
      // one, so switching the account comes first (§38.206).
      body = (
        <SetupCard
          title={isTr ? 'Bu hesapta İşletme Profili yok' : 'No Business Profile on this account'}
          text={
            hasAttemptedSameAccount
              ? isTr
                ? 'Yeniden bakıldı, profil bulunamadı. İşletmenizin kayıtlı olduğu Google hesabıyla bağlanın ya da yeni bir profil açın.'
                : 'Checked again, still no profile. Connect with the Google account your business is registered under, or create a profile.'
              : isTr
                ? 'İşletme Profili çoğu zaman başka bir Google hesabındadır. İşletmenizin kayıtlı olduğu hesapla bağlanın.'
                : 'The profile is often under another Google account. Connect with the one your business is registered under.'
          }
        >
          <div className={buttons}>
            {switchButton('bz-btn-primary')}
            {!hasAttemptedSameAccount && (
              <button
                type="button"
                onClick={async () => {
                  setHasAttemptedSameAccount(true);
                  await loadInlineLocations(true, { resetAutoRetry: true });
                }}
                disabled={loadingLocations || waiting}
                className="bz-btn"
              >
                {isTr ? 'Bu hesaba yeniden bak' : 'Check this account again'}
              </button>
            )}
            <a
              href="https://business.google.com/create"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center px-2 text-[14px] text-pn-ink underline underline-offset-4"
            >
              {isTr ? 'Yeni profil aç' : 'Create a profile'}
            </a>
          </div>
          {connectError && (
            <p role="alert" className="mt-3 text-[14px] text-pn-negative">
              {connectError}
            </p>
          )}
        </SetupCard>
      );
    } else {
      body = (
        <SetupCard title={pickTitle}>
          <div className={buttons}>{reloadButton}</div>
        </SetupCard>
      );
    }
  } else {
    body = (
      <section
        id="google-reply"
        aria-label={isTr ? 'Google yorumları' : 'Google reviews'}
        tabIndex={-1}
        className="scroll-mt-24 focus:outline-none"
      >
        {connectionBroken && (
          // §53 — the stored token belongs to another Google Cloud project, or
          // Google revoked it. The last fetched reviews stay visible.
          <div className="bz-card mb-3 flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <p role="alert" className="max-w-[68ch] text-[14px] leading-[1.6] text-pn-ink">
              {brokenText}
            </p>
            <span className="shrink-0">{reconnectButton}</span>
          </div>
        )}
        {reviewsError && (
          <AlertBanner kind="danger" className="mb-3" onDismiss={() => setReviewsError(null)}>
            {reviewsError}
          </AlertBanner>
        )}
        <GoogleReviewsInbox
          restaurantId={restaurantId}
          restaurantName={restaurantName}
          locale={isTr ? 'tr' : 'en'}
          canWrite={canWrite !== false}
          aiEnabled={Boolean(status.googleAiEnabled)}
          profileSlot={profileSlot}
          showHealthCard={showHealthCard}
          onDisconnect={disconnectGoogle}
          onConnectionProblem={() => setConnectionProblem(true)}
          initialPage={initialData?.inbox ?? null}
          headState={headState}
          headMenu={headMenu}
        />
      </section>
    );
  }

  return (
    <>
      {body}
      {disconnectDialog}
    </>
  );
}
