/**
 * Platform link status model — single source for the owner "Platform
 * bağlantıları" surfaces (overview list, provider page, settings summary,
 * business detail strip, onboarding step).
 *
 * Pure + DB-agnostic: callers pass the restaurant row subset and the latest
 * check map; nothing here touches Prisma or `fetch`. Covered by
 * `tests/platform-link-status.test.ts`.
 *
 * State rules (evaluated in order, first match wins):
 *   1. locked  / admin_off   — external review platform + admin gate closed
 *                             (CLAUDE.md §5.2). Saved URL is left untouched.
 *   2. missing / no_url      — URL empty.
 *   3. off     / owner_off   — URL set, owner switched the platform off.
 *   4. issue   / url_error | url_warning — checkProviderUrl() not ok
 *                             (§19.4 — warnings stay non-blocking on save;
 *                             here they only change the label).
 *   5. issue   / test_failed — latest automated/manual check failed.
 *   6. connected / tested_ok | untested.
 */
import type { PlatformId } from '@/components/ui';
import { formatRelativeTime } from '@/lib/relative-time';
import {
  checkProviderUrl,
  describeDomainError,
  type DomainCheckResult,
} from '@/lib/integration-domains';
import {
  MANAGEABLE_PLATFORM_DEFS,
  MANAGED_REVIEW_PLATFORMS,
  type ManageablePlatformDef,
  type ManagedPlatformCategory,
  type PlatformEnabledField,
  type PlatformUrlField,
} from '@/lib/platform-management';
import { detectSector, getSectorPlatforms, SECTOR_PLATFORMS } from '@/lib/sector-platforms';
import { localizeCheckError } from '@/lib/platform-link-messages';

export type PlatformLinkState = 'connected' | 'issue' | 'missing' | 'off' | 'locked';

export type PlatformLinkReason =
  | 'tested_ok'
  | 'untested'
  | 'test_failed'
  | 'url_error'
  | 'url_warning'
  | 'no_url'
  | 'owner_off'
  | 'admin_off';

export interface LatestCheckLite {
  ok: boolean;
  checkedAt: string;
  error: string | null;
  statusCode: number | null;
}

/**
 * Restaurant subset the helper needs. URL/enabled columns are optional so
 * callers that select only part of them still type-check; a missing URL is
 * "empty" and a missing enabled flag falls back to the schema default (true).
 */
export type PlatformLinkRow = {
  category: string | null;
  externalPlatformsEnabled?: boolean | null;
  defaultRedirectPlatform?: string | null;
} & Partial<Record<PlatformUrlField, string | null>> &
  Partial<Record<PlatformEnabledField, boolean | null>>;

export interface PlatformLinkStatus {
  platform: ManageablePlatformDef;
  state: PlatformLinkState;
  reason: PlatformLinkReason;
  /** Trimmed saved URL, `null` when empty. */
  url: string | null;
  /** Review platform in the business's sector list; social/message always true. */
  inSector: boolean;
  isDefault: boolean;
  lastCheck: LatestCheckLite | null;
  /** Domain/path check result when the URL failed it (url_error / url_warning). */
  urlCheck: DomainCheckResult | null;
}

export interface PlatformLinkSummary {
  connected: number;
  issue: number;
  missing: number;
  /** Owner-off and admin-locked rows together ("Kapalı"). */
  off: number;
}

function trimmedUrl(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isEnabled(row: PlatformLinkRow, platform: ManageablePlatformDef): boolean {
  if (!platform.enabledField) return true;
  const value = row[platform.enabledField];
  // undefined / null → schema default (true).
  return value !== false;
}

function isInSector(platform: ManageablePlatformDef, allowed: Set<PlatformId>): boolean {
  if (platform.category !== 'review') return true;
  if (!platform.uiPlatformId) return true;
  return allowed.has(platform.uiPlatformId);
}

export function computePlatformLinkStatus(
  platform: ManageablePlatformDef,
  row: PlatformLinkRow,
  checks: Record<string, LatestCheckLite> | null | undefined,
  allowed: Set<PlatformId> = getSectorPlatforms(row.category),
): PlatformLinkStatus {
  const url = trimmedUrl(row[platform.urlField]);
  const lastCheck = checks?.[platform.provider] ?? null;
  const base = {
    platform,
    url,
    inSector: isInSector(platform, allowed),
    isDefault: Boolean(row.defaultRedirectPlatform) && row.defaultRedirectPlatform === platform.provider,
    lastCheck,
    urlCheck: null as DomainCheckResult | null,
  };

  if (platform.externalReview && row.externalPlatformsEnabled === false) {
    return { ...base, state: 'locked', reason: 'admin_off' };
  }
  if (!url) {
    return { ...base, state: 'missing', reason: 'no_url' };
  }
  if (!isEnabled(row, platform)) {
    return { ...base, state: 'off', reason: 'owner_off' };
  }
  const urlCheck = checkProviderUrl(platform.provider, url);
  if (!urlCheck.ok) {
    return {
      ...base,
      urlCheck,
      state: 'issue',
      reason: urlCheck.severity === 'warning' ? 'url_warning' : 'url_error',
    };
  }
  if (lastCheck && lastCheck.ok === false) {
    return { ...base, state: 'issue', reason: 'test_failed' };
  }
  return { ...base, state: 'connected', reason: lastCheck?.ok ? 'tested_ok' : 'untested' };
}

/**
 * Status for every manageable platform (Webhook / comingSoon excluded), in
 * MANAGEABLE_PLATFORM_DEFS order. `opts.categories` narrows the list
 * (e.g. `['review']` for the onboarding step / business detail strip).
 */
export function computePlatformLinkStatuses(
  row: PlatformLinkRow,
  checks: Record<string, LatestCheckLite> | null | undefined,
  opts?: { categories?: ManagedPlatformCategory[] },
): PlatformLinkStatus[] {
  const allowed = getSectorPlatforms(row.category);
  const categories = opts?.categories ? new Set(opts.categories) : null;
  return MANAGEABLE_PLATFORM_DEFS.filter((platform) => !categories || categories.has(platform.category)).map(
    (platform) => computePlatformLinkStatus(platform, row, checks, allowed),
  );
}

export function summarizePlatformLinks(list: PlatformLinkStatus[]): PlatformLinkSummary {
  const summary: PlatformLinkSummary = { connected: 0, issue: 0, missing: 0, off: 0 };
  for (const status of list) {
    if (status.state === 'connected') summary.connected += 1;
    else if (status.state === 'issue') summary.issue += 1;
    else if (status.state === 'missing') summary.missing += 1;
    else summary.off += 1; // off + locked
  }
  return summary;
}

/**
 * Main-list visibility. Social/message rows always show. A review platform
 * shows when it is in the business's sector list OR already has a saved URL
 * — the public resolver's `any_active` tier (§19.4.3) can still send
 * customers to an out-of-sector link, so the owner must be able to see and
 * remove it. Out-of-sector review platforms without a URL go into the
 * "Diğer platformlar" disclosure.
 */
export function isPlatformLinkVisible(status: PlatformLinkStatus): boolean {
  if (status.platform.category !== 'review') return true;
  return status.inSector || status.url !== null;
}

/** "3 platform bağlı, 1 tanesi düzeltilmeli." — one sentence, only what applies. */
export function describeLinkSummary(summary: PlatformLinkSummary, locale: 'tr' | 'en'): string {
  const { connected, issue, off } = summary;
  const total = connected + issue;
  if (locale === 'tr') {
    const offText = off > 0 ? ` ${off} platform kapalı.` : '';
    if (total === 0) return offText.trim() || 'Bağlı platform yok.';
    if (issue === 0) return `${total} platform bağlı.${offText}`;
    if (total === 1) return `1 platform bağlı, linkinin düzeltilmesi gerekiyor.${offText}`;
    return `${total} platform bağlı, ${issue === total ? 'hepsinin' : `${issue} tanesinin`} linki düzeltilmeli.${offText}`;
  }
  const platforms = (n: number) => `${n} ${n === 1 ? 'platform' : 'platforms'}`;
  const offText = off > 0 ? ` ${platforms(off)} switched off.` : '';
  if (total === 0) return offText.trim() || 'No platform connected.';
  if (issue === 0) return `${platforms(total)} connected.${offText}`;
  if (total === 1) return `1 platform connected, its link needs fixing.${offText}`;
  const which = issue === total ? 'all links need' : issue === 1 ? '1 link needs' : `${issue} links need`;
  return `${platforms(total)} connected, ${which} fixing.${offText}`;
}

const STATE_ORDER: Record<PlatformLinkState, number> = {
  issue: 0,
  connected: 1,
  missing: 2,
  off: 3,
  locked: 3,
};

/**
 * Sort: issue → connected → missing → off/locked, then by the sector's
 * platform priority (SECTOR_PLATFORMS), then catalogue order. Stable.
 */
export function sortPlatformLinkStatuses(
  list: PlatformLinkStatus[],
  category: string | null | undefined,
): PlatformLinkStatus[] {
  const sectorOrder = SECTOR_PLATFORMS[detectSector(category)];
  const catalogueIndex = new Map(MANAGEABLE_PLATFORM_DEFS.map((platform, index) => [platform.slug, index]));
  const sectorIndex = (status: PlatformLinkStatus) => {
    const id = status.platform.uiPlatformId;
    const index = id ? sectorOrder.indexOf(id) : -1;
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  };
  return [...list].sort((a, b) => {
    const byState = STATE_ORDER[a.state] - STATE_ORDER[b.state];
    if (byState !== 0) return byState;
    const bySector = sectorIndex(a) - sectorIndex(b);
    if (bySector !== 0) return bySector;
    return (catalogueIndex.get(a.platform.slug) ?? 0) - (catalogueIndex.get(b.platform.slug) ?? 0);
  });
}

/**
 * UI platform ids offered by the default-platform picker: in-sector review
 * platforms that are usable (URL + enabled + not admin-gated), plus the
 * stored default even when it is outside the sector list — the public
 * resolver honours the default regardless of sector, so it must not be
 * flagged as an orphan.
 */
export function defaultPickerPlatformIds(row: PlatformLinkRow): PlatformId[] {
  const allowed = getSectorPlatforms(row.category);
  const storedDefault = row.defaultRedirectPlatform ?? null;
  return MANAGED_REVIEW_PLATFORMS.filter((platform) => {
    if (!platform.uiPlatformId) return false;
    const isStoredDefault = storedDefault !== null && platform.provider === storedDefault;
    if (!allowed.has(platform.uiPlatformId) && !isStoredDefault) return false;
    if (platform.externalReview && row.externalPlatformsEnabled === false) return false;
    return Boolean(trimmedUrl(row[platform.urlField])) && isEnabled(row, platform);
  }).map((platform) => platform.uiPlatformId as PlatformId);
}

/**
 * Accepted active link count for "Tümünü kontrol et": links the retest
 * endpoint will actually test (URL + enabled + not gated).
 */
export function countTestableLinks(list: PlatformLinkStatus[]): number {
  return list.filter((status) => status.state === 'connected' || status.state === 'issue').length;
}

export { formatRelativeTime };

function shortError(error: string | null): string | null {
  if (!error) return null;
  const clean = error.replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  return clean.length > 140 ? `${clean.slice(0, 139)}…` : clean;
}

/** One-line, owner-facing explanation of a status (row sub-copy). */
export function describePlatformLinkStatus(
  status: PlatformLinkStatus,
  locale: 'tr' | 'en',
  nowMs: number,
): string {
  const isTr = locale === 'tr';
  const rel = status.lastCheck ? formatRelativeTime(status.lastCheck.checkedAt, locale, nowMs) : '';
  switch (status.reason) {
    case 'tested_ok':
      return isTr ? `Çalışıyor, ${rel} kontrol edildi` : `Works, checked ${rel}`;
    case 'untested':
      return isTr ? 'Kayıtlı, henüz kontrol edilmedi' : 'Saved, not checked yet';
    case 'test_failed': {
      const stored = status.lastCheck?.error ?? null;
      const error = shortError(stored ? localizeCheckError(stored, locale) : null);
      const base = isTr ? `Son kontrolde açılmadı (${rel}).` : `Did not open at the last check (${rel}).`;
      return error ? `${base} ${error}` : base;
    }
    case 'url_error':
    case 'url_warning':
      return status.urlCheck
        ? describeDomainError(status.platform.provider, status.urlCheck, locale)
        : isTr
          ? 'Link doğrulanamadı.'
          : 'Link could not be verified.';
    case 'no_url':
      if (status.platform.category !== 'review') {
        return isTr
          ? 'Ekleyince müşteri sayfanızda görünür.'
          : 'Shown on your customer page once added.';
      }
      return status.inSector
        ? isTr
          ? 'Ekleyince müşterileriniz burada da yorum bırakabilir.'
          : 'Customers can review you here too once added.'
        : isTr
          ? 'Sektörünüz için önerilmiyor.'
          : 'Not typical for your sector.';
    case 'owner_off':
      return isTr
        ? 'Siz kapattınız. Link kayıtlı, müşterilere önerilmiyor.'
        : 'You turned this off. The link is saved but not offered to customers.';
    case 'admin_off':
      return isTr
        ? 'Bu platform hesabınızda kapalı. Kayıtlı link korunur.'
        : 'This platform is off for your account. The saved link is kept.';
    default:
      return '';
  }
}

/** Percentages, dates and reasons live on the platform's own page; a row of the
 *  list says in words whether customers get there: "Çalışıyor, 30 günde 41 müşteri". */
export function platformRowText(status: PlatformLinkStatus, opens: number | undefined, locale: 'tr' | 'en'): string {
  const isTr = locale === 'tr';
  switch (status.reason) {
    case 'tested_ok':
    case 'untested': {
      const works =
        status.reason === 'tested_ok'
          ? isTr ? 'Çalışıyor' : 'Works'
          : isTr ? 'Henüz kontrol edilmedi' : 'Not checked yet';
      if (!opens) return works;
      const n = opens.toLocaleString(isTr ? 'tr-TR' : 'en-US');
      return isTr ? `${works}, 30 günde ${n} müşteri` : `${works}, ${n} ${opens === 1 ? 'customer' : 'customers'} in 30 days`;
    }
    case 'test_failed':
      return isTr ? 'Açılmıyor, bağlantıyı düzeltin' : 'Does not open, fix the link';
    case 'url_error':
      return isTr ? 'Bağlantı hatalı, düzeltin' : 'The link is wrong, fix it';
    case 'url_warning':
      return isTr ? 'İşletmenizin sayfasını açmıyor, düzeltin' : 'Does not open your business page, fix it';
    case 'owner_off':
      return isTr ? 'Kapalı, müşterilere gösterilmiyor' : 'Off, not shown to customers';
    case 'admin_off':
      return isTr ? 'Bu işletmede kapalı' : 'Off for this business';
    default:
      return isTr ? 'Eklenmedi' : 'Not added';
  }
}

/**
 * The routing rule in one or two sentences: which rating opens the review
 * page, and which platform. A chosen default whose link is missing, off or
 * locked is skipped by the public resolver, so it says that.
 */
export function describeRouting(
  row: PlatformLinkRow & { redirectMinRating?: number | null },
  checks: Record<string, LatestCheckLite> | null | undefined,
  locale: 'tr' | 'en',
): string {
  const isTr = locale === 'tr';
  const both = row.redirectMinRating === 4;
  const who = isTr
    ? `Yorum sayfası ${both ? '4 ve 5' : 'yalnız 5'} yıldız verene açılır.`
    : `The review page opens after ${both ? '4 or 5' : '5'} stars.`;
  const provider = row.defaultRedirectPlatform ?? null;
  if (!provider) {
    return `${who} ${isTr ? 'Hangi platformun açılacağı otomatik seçilir.' : 'The platform is chosen automatically.'}`;
  }
  const status = computePlatformLinkStatuses(row, checks, { categories: ['review'] }).find(
    (item) => item.platform.provider === provider,
  );
  const name = status?.platform.name ?? provider;
  const usable = status?.state === 'connected' || status?.state === 'issue';
  if (usable) return `${who} ${isTr ? `Önce ${name} açılır.` : `${name} opens first.`}`;
  return `${who} ${
    isTr
      ? `Seçtiğiniz ${name} şu an kullanılamıyor; sıradaki bağlı platform açılır.`
      : `Your choice, ${name}, cannot be used right now; the next connected platform opens.`
  }`;
}

/**
 * Review-link summary shared by the settings "Platform bağlantıları" tab,
 * the business detail strip and the businesses table: the review rows that
 * are in the sector OR configured (see isPlatformLinkVisible), summarised.
 * Keeping one definition means the surfaces never show different counts for
 * the same business.
 */
export function summarizeReviewPlatformLinks(
  row: PlatformLinkRow,
  checks: Record<string, LatestCheckLite> | null | undefined,
): PlatformLinkSummary {
  return summarizePlatformLinks(
    computePlatformLinkStatuses(row, checks, { categories: ['review'] }).filter(isPlatformLinkVisible),
  );
}

/**
 * Normalise a `GET /api/restaurants/[id]/integrations/checks` body
 * (`{ checks: { [provider]: {...} } }`) into the status helper's check map.
 * Anything malformed reads as "no checks" (= untested), never throws.
 */
export function parseLatestChecksPayload(payload: unknown): Record<string, LatestCheckLite> {
  const raw =
    payload && typeof payload === 'object' && 'checks' in payload
      ? (payload as { checks?: unknown }).checks
      : null;
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, LatestCheckLite> = {};
  for (const [provider, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue;
    const entry = value as Record<string, unknown>;
    if (typeof entry.ok !== 'boolean' || typeof entry.checkedAt !== 'string') continue;
    out[provider] = {
      ok: entry.ok,
      checkedAt: entry.checkedAt,
      error: typeof entry.error === 'string' ? entry.error : null,
      statusCode: typeof entry.statusCode === 'number' ? entry.statusCode : null,
    };
  }
  return out;
}
