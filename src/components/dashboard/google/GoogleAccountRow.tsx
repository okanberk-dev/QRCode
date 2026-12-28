'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import { googleAccountState, type GoogleAccountState, type GoogleAccountStatus } from '@/lib/google-account-state';

/** What the status endpoint says about the Google account (the fields the owner pages use). */
export interface GoogleStatusView extends GoogleAccountStatus {
  googleAiEnabled: boolean;
  selectedLocation: { title: string } | null;
  /** §53 — connection health (client changed / grant revoked). */
  connectionState?: 'not_connected' | 'connected' | 'reconnect_required' | 'broken';
}

type Row = { text: Record<'tr' | 'en', string>; action: Record<'tr' | 'en', string> | null };

const OPEN = { tr: 'Google yorumlarını aç', en: 'Open Google reviews' };
const ROWS: Record<GoogleAccountState | 'reconnect', Row> = {
  ready: {
    text: { tr: 'Bağlı. Bütün yorumlarınız Yorumlar sayfasında; oradan yanıtlarsınız.', en: 'Connected. All your reviews are on the Reviews page; you reply there.' },
    action: OPEN,
  },
  reconnect: {
    text: { tr: 'Bağlantının yenilenmesi gerekiyor. O zamana kadar yeni yorumlar gelmez.', en: 'The connection needs to be renewed. Until then no new reviews arrive.' },
    action: { tr: 'Bağlantıyı yenile', en: 'Renew the connection' },
  },
  pick_location: {
    text: { tr: 'Bağlı, ama bu işletme hesabınızdan henüz seçilmedi.', en: 'Connected, but this business is not chosen from your account yet.' },
    action: { tr: 'İşletmeyi seç', en: 'Choose the business' },
  },
  connect: {
    text: { tr: 'Bağlı değil. Yalnız bütün yorumları okuyup yanıtlamak için gerekir; bu sayfa hesap olmadan çalışır.', en: 'Not connected. Only needed to read and answer all your reviews; this page works without it.' },
    action: { tr: 'Google hesabını bağla', en: 'Connect Google account' },
  },
  coming_soon: {
    text: { tr: "Google'dan yanıt özelliği hesabınız için henüz açık değil. Bu sayfa bundan etkilenmez.", en: 'Replying on Google is not open for your account yet. This page is not affected.' },
    action: null,
  },
  unavailable: {
    text: { tr: "Google'dan yanıt özelliği henüz açık değil. Bu sayfa bundan etkilenmez.", en: 'Replying on Google is not open yet. This page is not affected.' },
    action: null,
  },
  plan_off: {
    text: { tr: "Google'dan yanıt bu işletmede kapalı.", en: 'Replying on Google is off for this business.' },
    action: null,
  },
  feature_off: {
    text: { tr: "Google'dan yanıt özelliği şu an kullanılamıyor.", en: "Replying on Google isn't available right now." },
    action: null,
  },
};

/**
 * Google İşletme Profili: the Google account of this business in one row. The
 * account is connected in one place only, Yorumlar → Google yorumları; this
 * row says where it stands and links there.
 */
export function GoogleAccountRow({
  initialStatus,
  restaurantId,
  locale,
}: {
  /** Prepared on the server for the first business; read here for the others. */
  initialStatus: GoogleStatusView | null;
  restaurantId: string;
  locale: 'tr' | 'en';
}) {
  const [status, setStatus] = useState(initialStatus);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (initialStatus) return;
    const controller = new AbortController();
    fetch(`/api/restaurants/${restaurantId}/google/business/status`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then(setStatus)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [initialStatus, restaurantId]);

  // Nothing on this page depends on the account: no row rather than an error.
  if (failed) return null;
  if (!status) return <SkBox className="h-11 w-full max-w-md" />;

  const state = googleAccountState(status);
  const renew =
    status.connected && (status.connectionState === 'reconnect_required' || status.connectionState === 'broken');
  const row = ROWS[renew && (state === 'ready' || state === 'pick_location') ? 'reconnect' : state];
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <h3 className="text-[15px] font-medium text-pn-ink">{locale === 'tr' ? 'Google hesabı' : 'Google account'}</h3>
        <p className="mt-0.5 max-w-[56ch] text-[13px] leading-[1.55] text-pn-muted">{row.text[locale]}</p>
      </div>
      {row.action && (
        <Link
          href={`/${locale}/dashboard/google-reviews?restaurantId=${encodeURIComponent(restaurantId)}`}
          className="bz-btn-ghost min-h-11 shrink-0"
        >
          {row.action[locale]}
        </Link>
      )}
    </div>
  );
}
