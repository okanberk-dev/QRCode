'use client';

// Owner `/dashboard/platforms/[provider]` — one platform, one business.
//
// Breadcrumb + platform name with its status → [Google: find the business by
// name] → one card: the link (field, how to find it while there is none), "show
// to customers", the last check in a sentence and the routing rule; a saved
// link is checked right away. "Kaydet" is there while something is unsaved →
// [WhatsApp button for low ratings]. The business is picked with the shell's
// switcher, the page follows `?restaurantId`.
//
// The sticky UnsavedChangesBar is intentionally not used here: at 390px it
// covered the URL input being typed into (WCAG 2.4.11). Dirty edits are
// guarded by an inline Save, `beforeunload`, the back links and a confirm when
// the shell switches business with an unsaved edit.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertBanner, APSwitch, Field, PageHeader } from '@/components/ui';
import { PlatformCard } from '@/components/dashboard/platforms/PlatformCard';
import { ApplyLinkToBusinesses } from '@/components/dashboard/platforms/ApplyLinkToBusinesses';
import { GoogleBusinessIntegrationPanel } from '@/components/dashboard/settings/sections/GoogleBusinessIntegrationPanel';
import { WhatsAppReviewCard } from '@/components/dashboard/platforms/WhatsAppReviewCard';
import { PlatformLogo } from '@/components/dashboard/platforms/PlatformLogo';
import { PlatformStatusPill } from '@/components/dashboard/platforms/PlatformStatusPill';
import { PlatformProviderSkeleton } from '@/components/dashboard/platforms/PlatformSkeletons';
import { useFocusClearance } from '@/components/dashboard/platforms/useFocusClearance';
import { formatWhatsAppNumber, normalizeWhatsAppUrl } from '@/lib/whatsapp';
import {
  ACTIVE_BUSINESS_STORAGE_KEY,
  resolveActiveRestaurantId,
  setRestaurantParam,
} from '@/lib/active-business';
import { checkProviderUrl, describeDomainError, type DomainCheckResult } from '@/lib/integration-domains';
import {
  PLATFORM_LINKS_LABEL,
  type ManageablePlatformDef,
  type PlatformEnabledField,
  type PlatformUrlField,
} from '@/lib/platform-management';
import {
  computePlatformLinkStatus,
  formatRelativeTime,
  describeRouting,
  type LatestCheckLite,
} from '@/lib/platform-link-status';
import { localizeCheckError } from '@/lib/platform-link-messages';
import PlanLockedNotice from '@/components/dashboard/plan/PlanLockedNotice';

export type ProviderRestaurantInfo = {
  id: string;
  name: string;
  category: string;
  address: string | null;
  city: string | null;
  googlePlaceId: string | null;
  externalPlatformsEnabled: boolean;
  defaultRedirectPlatform: string | null;
  redirectMinRating: number | null;
  // Stage 97 — opt-in WhatsApp channel for low-rating customers on the
  // public review surface (CLAUDE.md §19.1).
  whatsappReviewEnabled?: boolean;
  whatsappReviewMessage?: string | null;
} & Record<PlatformUrlField, string | null> &
  Record<PlatformEnabledField, boolean>;

interface PlatformProviderWizardProps {
  locale: 'tr' | 'en';
  platform: ManageablePlatformDef;
  restaurants: ProviderRestaurantInfo[];
  selectedRestaurantId: string;
  /** Latest link check per provider for every scoped business, loaded on the
   *  server so the first render already shows the real status. */
  checksByRestaurant: Record<string, Record<string, LatestCheckLite>>;
  /** Server render time — keeps relative check times hydration-stable. */
  serverNow: number;
}

type ProviderChecks = Record<string, LatestCheckLite>;

const NO_CHECKS: ProviderChecks = {};

// Small jobs around a saved link: words, not a row of buttons.
const TEXT_ACTION =
  'inline-flex min-h-[44px] items-center rounded-full px-2 text-[14px] text-pn-ink underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-pn-accent disabled:opacity-50 aria-disabled:opacity-50';

function readStoredRestaurantId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_BUSINESS_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** The outcome of the last check in one sentence. */
function checkSentence(check: LatestCheckLite, locale: 'tr' | 'en', nowMs: number): string {
  const isTr = locale === 'tr';
  const relative = formatRelativeTime(check.checkedAt, locale, nowMs);
  if (check.ok) return isTr ? `Çalışıyor, ${relative} kontrol edildi.` : `Works, checked ${relative}.`;
  const reason = check.error ? ` ${localizeCheckError(check.error, locale)}` : '';
  return isTr
    ? `Son kontrolde açılmadı (${relative}).${reason} Bazı platformlar bu kontrolü engeller; sayfayı açıp bakın.`
    : `Did not open at the last check (${relative}).${reason} Some platforms block this check; open the page to see.`;
}

export default function PlatformProviderWizard({
  locale,
  platform,
  restaurants,
  selectedRestaurantId: initialSelectedRestaurantId,
  checksByRestaurant,
  serverNow,
}: PlatformProviderWizardProps) {
  const isTr = locale === 'tr';
  const searchParams = useSearchParams();
  const queryRestaurantId = searchParams.get('restaurantId') ?? searchParams.get('restaurant');
  const [restaurantRows, setRestaurantRows] = useState(restaurants);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState(initialSelectedRestaurantId);
  const [resolved, setResolved] = useState<boolean>(() => Boolean(queryRestaurantId) || restaurants.length <= 1);
  const selectedRestaurant =
    restaurantRows.find((restaurant) => restaurant.id === selectedRestaurantId) ?? restaurantRows[0] ?? null;
  const selectedRestaurantRowId = selectedRestaurant?.id ?? null;
  const isWhatsApp = platform.slug === 'whatsapp';
  const currentUrl = selectedRestaurant ? selectedRestaurant[platform.urlField] ?? '' : '';
  // What the field shows for it: a phone number for WhatsApp, else the link.
  const savedText = isWhatsApp ? formatWhatsAppNumber(currentUrl) : currentUrl;
  const currentEnabled =
    selectedRestaurant && platform.enabledField ? Boolean(selectedRestaurant[platform.enabledField]) : true;

  const [url, setUrl] = useState(savedText);
  const [enabled, setEnabled] = useState(currentEnabled);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  // Per-business check map (server snapshot + checks run in this session).
  // Never starts empty for a business that has checks — an empty set read a
  // failing link as "Bağlı" and offered "Varsayılan platform yap" on it.
  const [checksByBusiness, setChecksByBusiness] = useState(checksByRestaurant);
  // True once the owner ran "Kontrol et" in this session — only then is the
  // result rendered inside the live region (the persisted check loaded on
  // mount is shown statically so it is not announced on page load).
  const [freshCheck, setFreshCheck] = useState(false);
  const [nowMs, setNowMs] = useState(serverNow);
  const [defaultSaving, setDefaultSaving] = useState(false);
  const [routingMessage, setRoutingMessage] = useState('');
  const [routingError, setRoutingError] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const changeLinkRef = useRef<HTMLAnchorElement | null>(null);
  // Gets the focus when "Kaydet" leaves the screen after a save (the field
  // would open the phone's keyboard again).
  const resultRef = useRef<HTMLDivElement | null>(null);
  // "Kaydet" pressed on an empty field: say what to write.
  const [asked, setAsked] = useState(false);
  useFocusClearance();

  useEffect(() => {
    setRestaurantRows(restaurants);
  }, [restaurants]);

  useEffect(() => {
    setChecksByBusiness(checksByRestaurant);
  }, [checksByRestaurant]);

  const checks = useMemo<ProviderChecks>(
    () => (selectedRestaurantRowId ? checksByBusiness[selectedRestaurantRowId] ?? NO_CHECKS : NO_CHECKS),
    [checksByBusiness, selectedRestaurantRowId],
  );

  // Writes go to the business the action was started for, even if the owner
  // switched business while the request was in flight.
  const patchChecks = useCallback((restaurantId: string, update: (current: ProviderChecks) => ProviderChecks) => {
    setChecksByBusiness((all) => ({ ...all, [restaurantId]: update(all[restaurantId] ?? NO_CHECKS) }));
  }, []);

  useEffect(() => setNowMs(Date.now()), []);

  // Read by the effect below without re-running it on every keystroke.
  const dirtyRef = useRef(false);
  const selectedIdRef = useRef(selectedRestaurantId);
  selectedIdRef.current = selectedRestaurantId;
  // The `?restaurantId` the owner chose to stay away from — the effect can
  // re-run for it (fresh server rows) before the URL change lands.
  const declinedQueryRef = useRef<string | null>(null);

  // Resolve the active business after mount (?restaurantId → remembered →
  // first) and keep the URL in sync without a server round trip. This also
  // follows the shell's business switcher. A switch with an unsaved edit
  // asks first; "cancel" puts the previous business back in the URL, which
  // the shell follows too.
  useEffect(() => {
    const next = resolveActiveRestaurantId({
      restaurants: restaurantRows,
      queryRestaurantId,
      storedRestaurantId: readStoredRestaurantId(),
    });
    if (!next) return;
    if (queryRestaurantId && queryRestaurantId === declinedQueryRef.current) return;
    declinedQueryRef.current = null;
    const current = selectedIdRef.current;
    if (next !== current && dirtyRef.current && restaurantRows.some((row) => row.id === current)) {
      const discard = window.confirm(
        isTr
          ? 'Kaydedilmemiş değişiklikler var. Başka bir işletmeye geçerseniz bu değişiklikler kaybolur. Devam edilsin mi?'
          : 'You have unsaved changes. Switching business discards them. Continue?',
      );
      if (!discard) {
        declinedQueryRef.current = queryRestaurantId;
        try {
          window.localStorage.setItem(ACTIVE_BUSINESS_STORAGE_KEY, current);
        } catch {
          /* storage blocked — the URL still carries the selection */
        }
        const search = setRestaurantParam(window.location.search, current);
        window.history.replaceState(null, '', `${window.location.pathname}?${search}`);
        window.dispatchEvent(new CustomEvent('buaze:active-restaurant-change', { detail: { restaurantId: current } }));
        return;
      }
    }
    setSelectedRestaurantId(next);
    setResolved(true);
    if (queryRestaurantId !== next) {
      const search = setRestaurantParam(window.location.search, next);
      window.history.replaceState(null, '', `${window.location.pathname}?${search}`);
    }
    // isTr is stable for the page's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryRestaurantId, restaurantRows]);

  // Resync the form ONLY when the selected business (or the platform page)
  // actually changes — keying on the row object re-ran after every save and
  // wiped the confirmation the moment it appeared.
  useEffect(() => {
    const row = restaurantRows.find((restaurant) => restaurant.id === selectedRestaurantRowId);
    if (!row) return;
    const link = row[platform.urlField] ?? '';
    setUrl(isWhatsApp ? formatWhatsAppNumber(link) : link);
    setEnabled(platform.enabledField ? Boolean(row[platform.enabledField]) : true);
    setError(null);
    setSuccess(null);
    setRoutingMessage('');
    setRoutingError(false);
    setFreshCheck(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [platform.enabledField, platform.urlField, selectedRestaurantRowId]);

  const dirty = url !== savedText || enabled !== currentEnabled;
  dirtyRef.current = dirty;
  const gated = selectedRestaurant?.externalPlatformsEnabled === false && platform.externalReview === true;

  // Leaving with unsaved edits (reload / tab close / external navigation).
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  // WhatsApp takes a plain phone number; the link is made from it on save.
  const linkFor = useCallback(
    (typed: string) => {
      const trimmed = typed.trim();
      if (!isWhatsApp || !trimmed) return trimmed;
      const number = normalizeWhatsAppUrl(trimmed);
      return number.ok ? number.url : trimmed;
    },
    [isWhatsApp],
  );

  const quality = useMemo<{ result: DomainCheckResult; message: string } | null>(() => {
    if (!url.trim()) return null;
    if (isWhatsApp) {
      const number = normalizeWhatsAppUrl(url);
      if (number.ok) return null;
      return {
        result: { ok: false, severity: 'error', reason: 'invalid_url' } as DomainCheckResult,
        message:
          number.reason === 'TOO_SHORT'
            ? isTr
              ? 'Numara eksik görünüyor.'
              : 'The number looks too short.'
            : isTr
              ? 'Numarayı ülke koduyla yazın, örneğin +90 555 111 22 33.'
              : 'Write the number with its country code, for example +1 415 555 2671.',
      };
    }
    const result = checkProviderUrl(platform.provider, url);
    if (result.ok) return null;
    return { result, message: describeDomainError(platform.provider, result, locale) };
  }, [isTr, isWhatsApp, locale, platform.provider, url]);

  const hardError = quality?.result.severity === 'error' ? quality.message : null;
  const warning = quality?.result.severity === 'warning' ? quality.message : null;
  const lastCheck = checks[platform.provider] ?? null;

  const savedStatus = useMemo(
    () => (selectedRestaurant ? computePlatformLinkStatus(platform, selectedRestaurant, checks) : null),
    [checks, platform, selectedRestaurant],
  );

  const confirmDiscard = () =>
    window.confirm(
      isTr
        ? 'Kaydedilmemiş değişiklikler var. Devam ederseniz bu değişiklikler kaybolur. Devam edilsin mi?'
        : 'You have unsaved changes. Continue and discard them?',
    );

  const guardLeave = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (dirty && !confirmDiscard()) event.preventDefault();
  };

  const updateSelectedRestaurant = (patch: Partial<ProviderRestaurantInfo>) => {
    if (!selectedRestaurant) return;
    setRestaurantRows((rows) =>
      rows.map((restaurant) => (restaurant.id === selectedRestaurant.id ? { ...restaurant, ...patch } : restaurant)),
    );
  };

  const handleSave = async () => {
    if (!selectedRestaurant || saving || gated) return;
    if (!dirty || hardError) {
      if (!url.trim()) setAsked(true);
      if (hardError || !url.trim()) inputRef.current?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);
    // The field stays editable while the PUT is in flight; remember what was
    // submitted so a newer edit is not overwritten when the save resolves.
    const submittedUrl = url;
    const payload: Record<string, string | boolean | null> = {
      [platform.urlField]: linkFor(url) || null,
    };
    if (platform.enabledField) payload[platform.enabledField] = enabled;
    try {
      const response = await fetch(`/api/restaurants/${selectedRestaurant.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.error || (isTr ? 'Kaydedilemedi.' : 'Could not save.'));
      }
      const savedUrl = (data?.[platform.urlField] ?? payload[platform.urlField] ?? '') as string;
      const nextPatch: Partial<ProviderRestaurantInfo> = {
        [platform.urlField]: savedUrl || null,
        defaultRedirectPlatform:
          data?.defaultRedirectPlatform === undefined
            ? selectedRestaurant.defaultRedirectPlatform
            : data.defaultRedirectPlatform,
      } as Partial<ProviderRestaurantInfo>;
      if (platform.enabledField) {
        Object.assign(nextPatch, {
          [platform.enabledField]: Boolean(data?.[platform.enabledField] ?? payload[platform.enabledField]),
        });
      }
      // A new URL invalidates the previous check result.
      if ((savedUrl || '').trim() !== currentUrl.trim()) {
        patchChecks(selectedRestaurant.id, (current) => {
          const next = { ...current };
          delete next[platform.provider];
          return next;
        });
        setFreshCheck(false);
      }
      updateSelectedRestaurant(nextPatch);
      setUrl((latest) => (latest === submittedUrl ? (isWhatsApp ? formatWhatsAppNumber(savedUrl) : savedUrl) : latest));
      setSuccess(savedUrl ? (isTr ? 'Kaydedildi.' : 'Saved.') : isTr ? 'Bağlantı kaldırıldı.' : 'Link removed.');
      window.requestAnimationFrame(() => resultRef.current?.focus());
      // A new link is checked at once, so a typo shows up here and not when a
      // customer opens it.
      if (savedUrl && savedUrl.trim() !== currentUrl.trim()) void checkLink(selectedRestaurant.id, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : isTr ? 'Kaydedilemedi.' : 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setUrl(savedText);
    setEnabled(currentEnabled);
    setError(null);
    setSuccess(null);
    // The Discard button unmounts once the form is clean — keep focus nearby.
    window.requestAnimationFrame(() => resultRef.current?.focus());
  };

  const checkLink = async (testedRestaurantId: string, afterSave = false) => {
    setTesting(true);
    try {
      const response = await fetch(
        `/api/restaurants/${testedRestaurantId}/integrations/${platform.provider}/test?locale=${locale}`,
        { method: 'POST' },
      );
      const data = await response.json().catch(() => ({}));
      if (response.status === 429) {
        // Throttled — NOT a broken link; never write a fake failed check.
        if (afterSave) return;
        const retryAfter = Number(response.headers.get('Retry-After') || '0');
        setError(
          isTr
            ? `Çok sık kontrol edildi. ${retryAfter > 0 ? `${retryAfter} saniye sonra` : 'Biraz sonra'} yeniden deneyin.`
            : `Too many checks. Try again ${retryAfter > 0 ? `in ${retryAfter} seconds` : 'shortly'}.`,
        );
        return;
      }
      if (!response.ok) {
        throw new Error(data?.error || (isTr ? 'Kontrol yapılamadı.' : 'Could not run the check.'));
      }
      patchChecks(testedRestaurantId, (current) => ({
        ...current,
        [platform.provider]: {
          ok: Boolean(data.ok),
          statusCode: typeof data.statusCode === 'number' ? data.statusCode : null,
          error: data.error ?? null,
          checkedAt: data.checkedAt ?? new Date().toISOString(),
        },
      }));
      setNowMs(Date.now());
      setFreshCheck(true);
    } catch (err) {
      // The link itself is saved; the daily check runs anyway.
      if (afterSave) return;
      setError(err instanceof Error && err.message ? err.message : isTr ? 'Kontrol yapılamadı.' : 'Could not run the check.');
    } finally {
      setTesting(false);
    }
  };

  const runTest = () => {
    if (!selectedRestaurant || testing || dirty || gated || !currentUrl) return;
    setError(null);
    setSuccess(null);
    void checkLink(selectedRestaurant.id);
  };

  const makeDefault = async () => {
    if (!selectedRestaurant || defaultSaving) return;
    setDefaultSaving(true);
    setRoutingMessage('');
    setRoutingError(false);
    setError(null);
    try {
      const response = await fetch(`/api/restaurants/${selectedRestaurant.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ defaultRedirectPlatform: platform.provider }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.error || (isTr ? 'Seçiminiz kaydedilemedi.' : 'Could not save your choice.'));
      }
      updateSelectedRestaurant({ defaultRedirectPlatform: platform.provider });
      setRoutingMessage(isTr ? `Artık önce ${platform.name} açılır.` : `${platform.name} opens first now.`);
      // The button unmounts once this platform is the default.
      window.requestAnimationFrame(() => changeLinkRef.current?.focus());
    } catch (err) {
      setRoutingError(true);
      setRoutingMessage(
        err instanceof Error && err.message ? err.message : isTr ? 'Seçiminiz kaydedilemedi.' : 'Could not save your choice.',
      );
    } finally {
      setDefaultSaving(false);
    }
  };

  if (!resolved) return <PlatformProviderSkeleton />;
  if (!selectedRestaurant || !savedStatus) return null;

  const linksLabel = isTr ? PLATFORM_LINKS_LABEL.tr : PLATFORM_LINKS_LABEL.en;
  const overviewHref = `/${locale}/dashboard/platforms?restaurantId=${encodeURIComponent(selectedRestaurant.id)}`;
  const isReview = platform.category === 'review';
  const trimmedUrl = url.trim();
  const fieldId = `platform-url-${platform.slug}`;
  const warningId = `${fieldId}-warn`;
  const fieldError =
    hardError ??
    (asked && !trimmedUrl
      ? isWhatsApp
        ? isTr ? 'Numaranızı yazın.' : 'Write your number.'
        : isTr ? 'Bağlantıyı yapıştırın.' : 'Paste the link.'
      : undefined);
  const canMakeDefault = isReview && savedStatus.state === 'connected' && !savedStatus.isDefault;

  const isGoogle = platform.slug === 'google';
  const fieldLabel = isWhatsApp
    ? isTr
      ? 'WhatsApp numaranız'
      : 'Your WhatsApp number'
    : isGoogle
      ? isTr
        ? 'Google yorum bağlantınız'
        : 'Your Google review link'
      : isTr
        ? `${platform.name} bağlantınız`
        : `Your ${platform.name} link`;

  const fieldHint = isWhatsApp
    ? isTr
      ? 'Müşteri sayfanızdaki WhatsApp simgesi bu numarayı açar.'
      : 'The WhatsApp icon on your customer page opens this number.'
    : isGoogle
      ? isTr
        ? 'İşletmenizi yukarıdan seçince kendiliğinden dolar.'
        : 'Filled in for you when you pick your business above.'
      : isReview
        ? isTr
          ? 'Yüksek puan veren müşterinin yorum bırakacağı sayfa.'
          : 'The page where a customer with a high rating leaves a review.'
        : isTr
          ? 'Müşteri sayfanızda simge olarak görünür.'
          : 'Shown as an icon on your customer page.';

  // A real sequence, shown only while there is no link yet.
  const steps =
    currentUrl || gated || isGoogle || isWhatsApp
      ? null
      : isReview
        ? isTr
          ? [
              `${platform.name} uygulamasında ya da sitesinde işletmenizin sayfasını açın.`,
              'Paylaş düğmesinden bağlantıyı kopyalayın. Bilgisayarda adres çubuğundaki adresi alın.',
              'Buraya yapıştırıp kaydedin, çalıştığını hemen kontrol ederiz.',
            ]
          : [
              `Open your business page in the ${platform.name} app or website.`,
              'Copy the link with the share button. On a computer, take the address bar.',
              'Paste it here and save. We check right away that it works.',
            ]
        : isTr
          ? [`${platform.name} profilinizi açın.`, 'Profil bağlantısını kopyalayın.', 'Buraya yapıştırıp kaydedin.']
          : [`Open your ${platform.name} profile.`, 'Copy the profile link.', 'Paste it here and save.'];

  return (
    <>
      <PageHeader
          trail={[{ label: linksLabel, href: overviewHref }]}
          onTrailNavigate={guardLeave}
          crumb={platform.name}
          title={
            <span className="inline-flex min-w-0 items-center gap-3">
              <PlatformLogo platform={platform} size={36} />
              <span className="min-w-0 break-words">{platform.name}</span>
            </span>
          }
          badge={<PlatformStatusPill state={savedStatus.state} locale={locale} />}
        />

      {gated && (
        <PlanLockedNotice
          module="externalPlatforms"
          locale={locale}
          variant="inline"
          surface="white"
          businessName={selectedRestaurant?.name}
          note={
            isTr
              ? 'Kayıtlı bağlantı korunur, bu sürede müşterilere gösterilmez.'
              : 'The saved link is kept, but customers do not see it meanwhile.'
          }
        />
      )}

      {platform.slug === 'google' && (
        <GoogleBusinessIntegrationPanel
          restaurant={selectedRestaurant}
          locale={locale}
          dirty={dirty}
          returnTo={`/${locale}/dashboard/platforms/google?restaurantId=${selectedRestaurant.id}`}
          profileHref={`/${locale}/dashboard/google-reviews?restaurantId=${encodeURIComponent(selectedRestaurant.id)}`}
          onGoogleLinkSelected={(next) => {
            updateSelectedRestaurant({
              googlePlaceId: next.googlePlaceId,
              googleReviewUrl: next.googleReviewUrl,
              googleEnabled: next.googleEnabled,
            });
            // Keep the form in step with the saved row so it doesn't read as
            // an unsaved edit.
            setUrl(next.googleReviewUrl ?? '');
            setEnabled(next.googleEnabled);
            patchChecks(selectedRestaurant.id, (current) => {
              const copy = { ...current };
              delete copy.google;
              return copy;
            });
            setFreshCheck(false);
            setSuccess(isTr ? 'Google bağlantısı güncellendi.' : 'Google link updated.');
          }}
        />
      )}

      <PlatformCard as="div">
        <div className={steps ? 'grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-12' : undefined}>
          <div className="min-w-0 max-w-[680px]">
            {error && (
              <div className="mb-4">
                <AlertBanner kind="danger" onDismiss={() => setError(null)}>
                  {error}
                </AlertBanner>
              </div>
            )}

            <Field label={fieldLabel} hint={fieldHint} htmlFor={fieldId} error={fieldError}>
              <input
                ref={inputRef}
                id={fieldId}
                aria-describedby={warning ? warningId : undefined}
                className="bz-input w-full text-[16px] sm:text-[14px]"
                type={isWhatsApp ? 'tel' : 'url'}
                inputMode={isWhatsApp ? 'tel' : 'url'}
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="done"
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  setSuccess(null);
                  setAsked(false);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void handleSave();
                  }
                }}
                placeholder={isWhatsApp ? '+90 555 111 22 33' : platform.placeholder}
                disabled={gated}
              />
            </Field>

            {warning && (
              <p id={warningId} className="mt-2 text-[13px] leading-[1.5] text-pn-warn">
                {warning}
              </p>
            )}

            {/* Save confirmation and the result of a check the owner ran: always
                mounted, so a change is announced. The check that was already
                there on load is shown, not read out. */}
            <div
              ref={resultRef}
              tabIndex={-1}
              role={success || freshCheck || testing ? 'status' : undefined}
              aria-live="polite"
              className="text-[14px] leading-[1.5] outline-none [&:not(:empty)]:mt-3"
            >
              {!dirty && !gated && (
                <>
                  {success && <span className="text-pn-positive">{success} </span>}
                  {testing ? (
                    <span className="text-pn-muted">{isTr ? 'Kontrol ediliyor.' : 'Checking.'}</span>
                  ) : currentUrl && lastCheck ? (
                    <span className={lastCheck.ok ? 'text-pn-muted' : 'text-pn-negative'}>
                      {checkSentence(lastCheck, locale, nowMs)}
                    </span>
                  ) : null}
                </>
              )}
            </div>

            {currentUrl && !dirty && !gated && (
              <div className="-mx-2 mt-1 flex flex-wrap items-center">
                <a href={currentUrl} target="_blank" rel="noopener noreferrer" className={TEXT_ACTION}>
                  {isTr ? 'Sayfayı aç' : 'Open the page'}
                  <span className="sr-only">{isTr ? ' (yeni sekmede)' : ' (new tab)'}</span>
                </a>
                <button type="button" onClick={runTest} aria-disabled={testing || undefined} className={TEXT_ACTION}>
                  {isTr ? 'Şimdi kontrol et' : 'Check now'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUrl('');
                    setSuccess(null);
                  }}
                  className={TEXT_ACTION}
                >
                  {isWhatsApp ? (isTr ? 'Numarayı kaldır' : 'Remove the number') : isTr ? 'Bağlantıyı kaldır' : 'Remove the link'}
                </button>
              </div>
            )}

            {platform.enabledField && trimmedUrl && (
              <div className="mt-6">
                <APSwitch
                  className="min-h-[44px] w-full"
                  label={isTr ? 'Müşterilere göster' : 'Show to customers'}
                  sublabel={isTr ? 'Kapalıyken bağlantı kayıtlı kalır.' : 'The link stays saved while this is off.'}
                  checked={enabled}
                  locked={gated}
                  onChange={(next) => {
                    setEnabled(next);
                    setSuccess(null);
                  }}
                />
              </div>
            )}

            {(dirty || !currentUrl) && !gated && (
              <div className="mt-6 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  aria-busy={saving || undefined}
                  className="bz-btn-primary disabled:opacity-60"
                >
                  {!trimmedUrl && currentUrl
                    ? isWhatsApp
                      ? isTr ? 'Numarayı kaldır' : 'Remove the number'
                      : isTr ? 'Bağlantıyı kaldır' : 'Remove the link'
                    : isTr ? 'Kaydet' : 'Save'}
                </button>
                {dirty && (
                  <button type="button" onClick={handleReset} disabled={saving} className="bz-btn">
                    {isTr ? 'Vazgeç' : 'Discard'}
                  </button>
                )}
              </div>
            )}

            {/* The business-wide rule lives on the overview (#yonlendirme); here it
                is one sentence with "open this one first". */}
            {isReview && currentUrl && (
              <div className="mt-6 border-t border-pn-line pt-5">
                <p className="text-[14px] leading-[1.55] text-pn-muted">{describeRouting(selectedRestaurant, checks, locale)}</p>
                <div className="-mx-2 mt-1 flex flex-wrap items-center">
                  {canMakeDefault && (
                    <button
                      type="button"
                      onClick={makeDefault}
                      aria-disabled={defaultSaving || undefined}
                      aria-busy={defaultSaving || undefined}
                      className={TEXT_ACTION}
                    >
                      {isTr ? `Önce ${platform.name} açılsın` : `Open ${platform.name} first`}
                    </button>
                  )}
                  <Link ref={changeLinkRef} href={`${overviewHref}#yonlendirme`} onClick={guardLeave} className={TEXT_ACTION}>
                    {isTr ? 'Ayarı değiştir' : 'Change the setting'}
                  </Link>
                </div>
                {/* Always mounted (live region); takes no space while empty. */}
                <p
                  role="status"
                  aria-live="polite"
                  className={`text-[13px] [&:not(:empty)]:mt-1 ${routingError ? 'text-pn-negative' : 'text-pn-positive'}`}
                >
                  {routingMessage}
                </p>
              </div>
            )}
          </div>

          {steps && (
            <section aria-labelledby="pl-steps-title" className="min-w-0">
              <h3 id="pl-steps-title" className="text-[15px] font-medium leading-[1.3] text-pn-ink">
                {isTr ? 'Bağlantıyı nasıl bulurum?' : 'Where do I find the link?'}
              </h3>
              <ol className="mt-3 space-y-2.5">
                {steps.map((step, index) => (
                  <li key={step} className="flex gap-2.5 text-[14px] leading-[1.5] text-pn-muted">
                    <span aria-hidden="true" className="w-4 shrink-0 tabular-nums text-pn-ink">
                      {index + 1}
                    </span>
                    {step}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      </PlatformCard>

      {isWhatsApp && (
        <WhatsAppReviewCard
          key={selectedRestaurant.id}
          restaurantId={selectedRestaurant.id}
          restaurantName={selectedRestaurant.name}
          hasNumber={normalizeWhatsAppUrl(selectedRestaurant.whatsappUrl ?? '').ok}
          initialEnabled={selectedRestaurant.whatsappReviewEnabled === true}
          initialMessage={selectedRestaurant.whatsappReviewMessage ?? null}
          locale={locale}
          onSaved={updateSelectedRestaurant}
        />
      )}

      {/* §49 franchise — copy a saved contact-channel link (Instagram,
          Facebook, WhatsApp) to the other businesses. Not for review
          platforms: every branch has its own review page. */}
      {!isReview && restaurantRows.length > 1 && currentUrl && !dirty && !gated && (
        <ApplyLinkToBusinesses
          key={`${selectedRestaurant.id}-${platform.slug}`}
          locale={locale}
          platformName={platform.name}
          urlField={platform.urlField}
          url={currentUrl}
          sourceRestaurantId={selectedRestaurant.id}
          businesses={restaurantRows.map((restaurant) => ({
            id: restaurant.id,
            name: restaurant.name,
            url: restaurant[platform.urlField] ?? null,
          }))}
          onApplied={(ids, savedUrl) => {
            const idSet = new Set(ids);
            setRestaurantRows((rows) =>
              rows.map((restaurant) =>
                idSet.has(restaurant.id) ? { ...restaurant, [platform.urlField]: savedUrl } : restaurant,
              ),
            );
            // A new link invalidates those businesses' previous check.
            for (const id of ids) {
              patchChecks(id, (current) => {
                const next = { ...current };
                delete next[platform.provider];
                return next;
              });
            }
          }}
        />
      )}
    </>
  );
}
