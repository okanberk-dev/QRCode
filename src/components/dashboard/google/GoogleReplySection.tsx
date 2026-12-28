'use client';

// Yorumlar → Google yorumları, below the rating strip: the Google account of
// this business. Not connected → one card with one button; connected without a
// location → the location list; ready → the reply inbox (§54). This is the
// only place an owner connects a Google account.
//
// Mounted with `key={restaurantId}`: switching business remounts it, so no
// state below is ever reset by hand. `onReplyState` tells the page whether the
// first status request has settled and what the account state is.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { AlertBanner, useConfirmDialog } from '@/components/ui';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import { GoogleReviewsInbox } from '@/components/dashboard/google/inbox/GoogleReviewsInbox';
import type { InboxPage } from '@/components/dashboard/google/inbox/inbox-client';
import { googleAccountState, type GoogleAccountState } from '@/lib/google-account-state';
import { ownerGoogleMessage } from '@/lib/google-owner-copy';
import { SUPPORT_EMAIL } from '@/lib/company-constants';
import type { GoogleStatusView } from './GoogleAccountRow';
import { GoogleLocationPicker } from './GoogleLocationPicker';
import { BANNER_TOUCH_CLS, ownerBodyMessage } from './places-client';

const COPY = {
  tr: {
    connectTitle: 'Bütün Google yorumlarınızı okuyun ve yanıtlayın',
    connectBody:
      "Google İşletme Profili'nin sahibi ya da yöneticisi olan hesapla bir kez giriş yapın. Yorumların hepsi bu sayfada listelenir, yanıtınız Google'da yayımlanır.",
    connect: 'Google hesabını bağla',
    connectOwner: 'Google hesabını işletme sahibi bağlayabilir.',
    reconnect: 'Yeniden bağla',
    closedTitle: "Google'dan yanıt henüz açık değil",
    closedBody:
      'Açılınca Google hesabınızı bu sayfadan bağlar, bütün yorumlarınızı buradan yanıtlarsınız. Puanınız, örnek yorumlar ve profil kontrolü bunu beklemeden çalışır.',
    offTitle: "Google'dan yanıt kapalı",
    retry: 'Tekrar dene',
    disconnectTitle: 'Google bağlantısı kesilsin mi?',
    disconnectBody: 'Google hesap bağlantısı kesilecek. Yorumları burada görmek için yeniden bağlamanız gerekir.',
    disconnect: 'Bağlantıyı kes',
    disconnectFailed: 'Bağlantı kesilemedi. Tekrar deneyin.',
    cancel: 'Vazgeç',
  },
  en: {
    connectTitle: 'Read and answer all your Google reviews',
    connectBody:
      'Sign in once with the account that owns or manages your Google Business Profile. All your reviews are listed on this page, and your reply is published on Google.',
    connect: 'Connect Google account',
    connectOwner: 'The business owner can connect the Google account.',
    reconnect: 'Reconnect',
    closedTitle: 'Replying on Google is not open yet',
    closedBody:
      'Once it opens, you connect your Google account on this page and answer all your reviews here. Your rating, the sample reviews and the profile check work without it.',
    offTitle: 'Replying on Google is off',
    retry: 'Try again',
    disconnectTitle: 'Disconnect Google?',
    disconnectBody: 'Your Google account will be disconnected. Connect again to see your reviews here.',
    disconnect: 'Disconnect',
    disconnectFailed: "Couldn't disconnect. Please try again.",
    cancel: 'Cancel',
  },
} as const;

export interface GoogleReplyState {
  /** The first status request finished (success or failure). */
  settled: boolean;
  account: GoogleAccountState | null;
}

export interface GoogleReplySectionProps {
  restaurantId: string;
  /** Name of the business, for the quick-reply templates and review cards. */
  restaurantName: string;
  /** Place ID of the listing the owner picked: its location is chosen for them. */
  placeId: string | null;
  locale: 'tr' | 'en';
  /** Reports the state of the Google account to the page (see file header). */
  onReplyState: (restaurantId: string, state: GoogleReplyState) => void;
  /** Server-known: false for a read-only team member. */
  canWrite?: boolean;
  /**
   * Status and first inbox page prepared on the server for this business
   * (§56). With it the section shows the inbox without any request.
   */
  initialData?: { status: unknown; inbox: InboxPage | null } | null;
  /** The page first asks for the listing: load the status, draw nothing. */
  hidden?: boolean;
}

export function GoogleReplySection({
  restaurantId,
  restaurantName,
  placeId,
  locale,
  onReplyState,
  canWrite,
  initialData,
  hidden = false,
}: GoogleReplySectionProps) {
  const copy = COPY[locale];
  const serverStatus = (initialData?.status as GoogleStatusView | undefined) ?? null;
  const [status, setStatus] = useState<GoogleStatusView | null>(serverStatus);
  const [loading, setLoading] = useState(!serverStatus);
  const [settled, setSettled] = useState(Boolean(serverStatus));
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  // §54 — a send / sync in the inbox said the Google connection must be renewed.
  const [connectionProblem, setConnectionProblem] = useState(false);
  // Newest status request wins.
  const seqRef = useRef(0);

  const loadStatus = async () => {
    const seq = ++seqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/restaurants/${restaurantId}/google/business/status`);
      const data = await res.json().catch(() => null);
      if (seq !== seqRef.current) return;
      if (res.ok && data) setStatus(data);
      else setError(ownerBodyMessage(data, locale));
    } catch {
      if (seq !== seqRef.current) return;
      setError(ownerGoogleMessage('GOOGLE_NETWORK_ERROR', locale));
    }
    setLoading(false);
    setSettled(true);
  };

  // Once per mount; a status prepared on the server (§56) needs no request.
  // The ref keeps the React StrictMode double effect from sending it twice.
  const startedRef = useRef(Boolean(serverStatus));
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void loadStatus();
    // Mount-only (see above).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Google sign-in; the callback returns to this page and this business. */
  const connect = async () => {
    if (connecting) return;
    setConnecting(true);
    setConnectError(null);
    try {
      const returnTo = `/${locale}/dashboard/google-reviews?restaurantId=${encodeURIComponent(restaurantId)}`;
      const res = await fetch('/api/integrations/google/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ returnTo }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.url) {
        window.location.href = data.url;
        return;
      }
      // The route's `message` is operator wording: map by machine code.
      setConnectError(
        ownerGoogleMessage(
          data?.configured === false || data?.error === 'missing_google_client_id'
            ? 'missing_google_client_id'
            : res.status === 401
              ? 'UNAUTHORIZED'
              : 'token-error',
          locale,
        ),
      );
    } catch {
      setConnectError(ownerGoogleMessage('GOOGLE_NETWORK_ERROR', locale));
    }
    setConnecting(false);
  };

  /** Google's account chooser opens because the old connection is gone. */
  const connectOther = async () => {
    try {
      await fetch('/api/integrations/google/disconnect', { method: 'POST' });
    } catch {
      /* best effort: the sign-in below replaces the connection anyway */
    }
    await connect();
  };

  const [disconnectDialog, askConfirm] = useConfirmDialog();
  const disconnect = () =>
    askConfirm({
      title: copy.disconnectTitle,
      body: copy.disconnectBody,
      confirmLabel: copy.disconnect,
      cancelLabel: copy.cancel,
      variant: 'danger',
      onConfirm: async () => {
        const res = await fetch('/api/integrations/google/disconnect', { method: 'POST' }).catch(() => null);
        if (res?.ok) void loadStatus();
        else setConnectError(copy.disconnectFailed);
      },
    });

  const account = status ? googleAccountState(status) : null;

  const onReplyStateRef = useRef(onReplyState);
  useEffect(() => {
    onReplyStateRef.current = onReplyState;
  }, [onReplyState]);
  useEffect(() => {
    onReplyStateRef.current(restaurantId, { settled, account });
  }, [restaurantId, settled, account]);

  if (hidden) return null;

  const connectErrorBanner = connectError && (
    <AlertBanner kind="danger" onDismiss={() => setConnectError(null)} className={BANNER_TOUCH_CLS}>
      {connectError}
    </AlertBanner>
  );
  const card = (children: ReactNode) => <section className="bz-card space-y-4 p-5 sm:p-6">{children}</section>;
  const note = (title: string, body: string, action?: ReactNode) =>
    card(
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
        <div className="min-w-0">
          <h2 className="pn-card-title text-pn-ink">{title}</h2>
          <p className="mt-1.5 max-w-[68ch] text-[14px] leading-[1.55] text-pn-muted">{body}</p>
        </div>
        {action}
      </div>,
    );

  // A stored token of another Google project, or access Google revoked (§53):
  // the reviews already fetched stay on screen, one sign-in fixes both.
  const renewBanner = status?.connected &&
    status.replyAvailability !== 'coming_soon' &&
    (connectionProblem || status.connectionState === 'reconnect_required' || status.connectionState === 'broken') && (
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <AlertBanner kind="warn">
          {ownerGoogleMessage(
            status.connectionState === 'reconnect_required' ? 'reply_reconnect_client_changed' : 'reply_connection_broken',
            locale,
          )}
        </AlertBanner>
        <button
          type="button"
          className="bz-btn-primary min-h-11 w-full shrink-0 sm:w-auto"
          disabled={connecting}
          onClick={() => void connect()}
        >
          {copy.reconnect}
        </button>
      </div>
    );

  let body: ReactNode;
  if (!status) {
    body = loading ? (
      card(
        <div className="space-y-3" aria-busy="true">
          <SkBox className="h-6 w-64 max-w-full" />
          <SkBox className="h-4 w-full max-w-2xl" />
          <SkBox className="h-11 w-48 rounded-full" />
        </div>,
      )
    ) : (
      card(
        <>
          <AlertBanner kind="danger">{error}</AlertBanner>
          <button type="button" className="bz-btn-ghost min-h-11" onClick={() => void loadStatus()}>
            <RefreshCw size={14} aria-hidden="true" />
            {copy.retry}
          </button>
        </>,
      )
    );
  } else if (account === 'ready') {
    body = (
      <GoogleReviewsInbox
        locationLabel={status.selectedLocation?.title ?? null}
        restaurantId={restaurantId}
        restaurantName={restaurantName}
        locale={locale}
        canWrite={canWrite !== false}
        aiEnabled={Boolean(status.googleAiEnabled)}
        onDisconnect={disconnect}
        onConnectionProblem={() => setConnectionProblem(true)}
        initialPage={initialData?.inbox ?? null}
      />
    );
  } else if (account === 'pick_location') {
    body = card(
      <GoogleLocationPicker
        restaurantId={restaurantId}
        placeId={canWrite === false ? null : placeId}
        locale={locale}
        connecting={connecting}
        onReconnect={() => void connect()}
        onOtherAccount={() => void connectOther()}
        onSelected={() => void loadStatus()}
      />,
    );
  } else if (account === 'connect') {
    body = note(
      copy.connectTitle,
      canWrite === false ? copy.connectOwner : copy.connectBody,
      canWrite === false ? undefined : (
        <button type="button" onClick={() => void connect()} disabled={connecting} className="bz-btn-primary min-h-11 shrink-0">
          {connecting ? (
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          ) : (
            <ExternalLink size={16} aria-hidden="true" />
          )}
          {copy.connect}
        </button>
      ),
    );
  } else if (account === 'plan_off') {
    body = note(
      copy.offTitle,
      ownerGoogleMessage('reply_plan_off', locale),
      <a href={`mailto:${SUPPORT_EMAIL}`} className="bz-btn-ghost min-h-11 shrink-0">
        {ownerGoogleMessage('reply_plan_off_cta', locale)}
      </a>,
    );
  } else {
    // Not open for this account or for anyone: no button that would lead
    // through a full Google sign-in into a dead end.
    body = note(
      copy.closedTitle,
      account === 'feature_off' ? ownerGoogleMessage('reply_feature_off', locale) : copy.closedBody,
    );
  }

  return (
    <>
      {renewBanner}
      {connectErrorBanner}
      {body}
      {disconnectDialog}
    </>
  );
}
