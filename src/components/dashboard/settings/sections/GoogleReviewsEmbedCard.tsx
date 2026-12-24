'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertBanner } from '@/components/ui';
import { Segmented } from '@/components/ui/Segmented';
import { SettingsCard } from '../SettingsCard';
import { ownerGoogleMessage } from '@/lib/google-owner-copy';

const APP_URL =
  typeof process !== 'undefined' && process.env.NEXT_PUBLIC_APP_URL
    ? process.env.NEXT_PUBLIC_APP_URL
    : 'https://www.buaze.com';

interface StatusPayload {
  tenantAllowed?: boolean;
  connected?: boolean;
  connectionState?: 'not_connected' | 'connected' | 'reconnect_required' | 'broken';
  selectedLocation?: unknown;
  showcase?: { fetchedAt: string | null; totalReviewCount: number } | null;
}

/**
 * Google reviews widget code (CLAUDE.md §53). Renders nothing for a workspace
 * outside GBP_ALLOWED_TENANTS; otherwise the iframe snippet for
 * `/embed/{slug}/google`, which reads the server cache only.
 */
export default function GoogleReviewsEmbedCard({
  restaurantId,
  slug,
  locale,
}: {
  restaurantId: string;
  slug: string;
  locale: 'tr' | 'en';
}) {
  const isTr = locale === 'tr';
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/restaurants/${restaurantId}/google/business/status`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: StatusPayload | null) => {
        if (!cancelled) setStatus(data ?? {});
      })
      .catch(() => {
        if (!cancelled) setStatus({});
      });
    return () => {
      cancelled = true;
    };
  }, [restaurantId]);

  const snippet = useMemo(() => {
    const lang = isTr ? '' : '&lang=en';
    return `<iframe src="${APP_URL}/embed/${slug}/google?theme=${theme}${lang}" width="100%" height="620" frameborder="0" loading="lazy" title="${isTr ? 'Google yorumları' : 'Google reviews'}" style="border:none;max-width:640px"></iframe>`;
  }, [slug, theme, isTr]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard denied — user can select the code */
    }
  };

  if (!status) return null;

  const ready = Boolean(status.connected && status.selectedLocation && status.showcase?.fetchedAt);

  // Only for workspaces Google access is open to: a card that says "soon" helps nobody.
  if (status.tenantAllowed === false) return null;

  return (
    <SettingsCard
      title={isTr ? 'Google yorum kutusu' : 'Google review box'}
      description={
        ready
          ? isTr
            ? 'Google ortalamanız ve son Google yorumlarınız sitenizde görünür, 6–12 saatte bir yenilenir.'
            : 'Your Google average and latest Google reviews on your site, refreshed every 6–12 hours.'
          : undefined
      }
    >
      {!ready ? (
        <p className="text-[14px] leading-[1.5] text-pn-muted">
          {isTr
            ? 'Google hesabınızı bağlayıp konumunuzu seçtiğinizde kod burada görünür.'
            : 'The code appears here once you connect your Google account and pick your location.'}{' '}
          <Link
            href={`/${locale}/dashboard/google-reviews?restaurantId=${restaurantId}`}
            className="text-pn-ink underline underline-offset-4"
          >
            {isTr ? 'Google yorumlarını açın' : 'Open Google reviews'}
          </Link>
        </p>
      ) : (
        <>
          {(status.connectionState === 'reconnect_required' || status.connectionState === 'broken') && (
            <div className="mb-4">
              <AlertBanner kind="warn">
                {ownerGoogleMessage(
                  status.connectionState === 'reconnect_required'
                    ? 'reply_reconnect_client_changed'
                    : 'reply_connection_broken',
                  locale,
                )}
              </AlertBanner>
            </div>
          )}
          <Segmented
            ariaLabel={isTr ? 'Zemin' : 'Background'}
            value={theme}
            onChange={setTheme}
            items={[
              { id: 'light', label: isTr ? 'Açık' : 'Light' },
              { id: 'dark', label: isTr ? 'Koyu' : 'Dark' },
            ]}
          />
          <pre
            tabIndex={0}
            aria-label={isTr ? 'Google kutusunun kodu' : 'Google box code'}
            className="mt-4 whitespace-pre-wrap break-all rounded-[16px] bg-pn-canvas p-4 text-[13px] leading-[1.55] text-pn-ink"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {snippet}
          </pre>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <button type="button" onClick={copy} className="bz-btn">
              <span aria-live="polite">{copied ? (isTr ? 'Kopyalandı' : 'Copied') : isTr ? 'Kodu kopyala' : 'Copy code'}</span>
            </button>
            <a
              href={`/embed/${slug}/google?theme=${theme}${isTr ? '' : '&lang=en'}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center text-[14px] text-pn-ink underline underline-offset-4"
            >
              {isTr ? 'Önizlemeyi aç' : 'Open the preview'}
            </a>
          </div>
        </>
      )}
    </SettingsCard>
  );
}
