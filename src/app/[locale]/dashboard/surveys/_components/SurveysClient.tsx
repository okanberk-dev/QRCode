'use client';

// Surveys list (CLAUDE.md §42, server hydration §40.10).
//
// - The server hands over the active business's surveys; the first paint has no
//   skeleton. Rows are cached per business, so a business that was NOT
//   hydrated shows a skeleton and fetches, and one business's surveys are never
//   drawn under another business's heading.
// - The shell's business switcher is the only business picker. Owners with
//   several businesses get one toolbar segment: "This business" (follows the
//   switcher) or "All businesses" (a local list filter), next to the summary.
// - One card, one row per survey: name, state, answers, last answer. Drafts
//   come first, they are what still has to be done. One quiet action (publish
//   the draft, copy the live link); the rest sits in the row's menu. A viewer
//   only gets "copy link" and "open results".
// - Publishing opens the survey's share screen: the link and the QR code are
//   what somebody needs next.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BarChart3, Check, Copy, EyeOff, Link2, Loader2, MoreHorizontal, Pencil, Plus, Send, Trash2 } from 'lucide-react';
import type { Locale } from '@/lib/translations';
import {
  EmptyState,
  ErrorState,
  PageHeader,
  PulseMenu,
  PulseMenuDivider,
  PulseMenuItem,
  Segmented,
  useConfirmDialog,
} from '@/components/ui';
import { useActiveBusinessSelection } from '@/components/audits/useActiveBusinessSelection';
import { formatStampInTimeZone } from '@/lib/timezone';
import type { SurveyListRow } from '@/lib/surveys-query';
import { MENU_TOUCH } from './menu-touch';
import PlanLockedNotice from '@/components/dashboard/plan/PlanLockedNotice';
import ModuleTrialNote from '@/components/dashboard/plan/ModuleTrialNote';
import {
  connectionErrorMessage,
  copyText,
  readSurveyApiError,
  surveyPublicUrl,
} from './survey-owner-ui';

interface RestaurantOption {
  id: string;
  name: string;
  category: string | null;
  /** Admin master switch (feature-access). */
  surveysEnabled: boolean;
}

interface Props {
  locale: Locale;
  restaurants: RestaurantOption[];
  /** Business the server resolved (URL `?restaurantId`, else the first one). */
  initialActiveRestaurantId: string | null;
  initialSurveys: SurveyListRow[];
  /** Business `initialSurveys` belong to. */
  initialSurveysFor: string | null;
  publicBaseUrl: string;
  /** Viewer (read-only team member) = false. The API is the real gate. */
  canWrite: boolean;
}

/** Cache key for the "all businesses" list. */
const ALL_KEY = '__all__';

type Scope = 'business' | 'all';

export default function SurveysClient({
  locale,
  restaurants,
  initialActiveRestaurantId,
  initialSurveys,
  initialSurveysFor,
  publicBaseUrl,
  canWrite,
}: Props) {
  const isTr = locale === 'tr';
  const router = useRouter();

  // Follows the shell's business switcher (the only business picker).
  const { activeId: activeRestaurantId, ready: businessReady } = useActiveBusinessSelection(
    restaurants,
    initialActiveRestaurantId,
  );
  // "All businesses" is a local list filter; picking a business in the shell
  // switcher brings the list back to that business.
  const multiBusiness = restaurants.length > 1;
  const [scope, setScope] = useState<Scope>('business');
  useEffect(() => {
    const back = () => setScope('business');
    window.addEventListener('buaze:active-restaurant-change', back);
    return () => window.removeEventListener('buaze:active-restaurant-change', back);
  }, []);
  // `null` = every business the owner may see.
  const listRestaurantId = scope === 'all' && multiBusiness ? null : activeRestaurantId;

  const [cache, setCache] = useState<Record<string, SurveyListRow[]>>(() =>
    initialSurveysFor ? { [initialSurveysFor]: initialSurveys } : {},
  );
  // The shell rewrites `?restaurantId` and the server page renders again with
  // that business's rows: take them without a client request.
  useEffect(() => {
    if (!initialSurveysFor) return;
    setCache((prev) => ({ ...prev, [initialSurveysFor]: initialSurveys }));
  }, [initialSurveysFor, initialSurveys]);

  const key = listRestaurantId ?? ALL_KEY;
  const rows = cache[key];
  const requestedRef = useRef<Set<string>>(new Set());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  // A business the server did not hydrate: fetch just that business's list.
  useEffect(() => {
    if (!businessReady || rows !== undefined) return;
    const requested = requestedRef.current;
    if (requested.has(key)) return;
    requested.add(key);
    setLoadError(null);
    let cancelled = false;
    const url = listRestaurantId
      ? `/api/surveys?restaurantId=${encodeURIComponent(listRestaurantId)}`
      : '/api/surveys';
    (async () => {
      try {
        const res = await fetch(url, { credentials: 'include' });
        if (!res.ok) throw new Error('fetch_failed');
        const json = (await res.json()) as { surveys?: SurveyListRow[] };
        if (!cancelled) {
          setCache((prev) => ({
            ...prev,
            [key]: Array.isArray(json.surveys) ? json.surveys : [],
          }));
        }
      } catch {
        requested.delete(key);
        if (!cancelled) {
          setLoadError(
            isTr ? 'Anketler yüklenemedi.' : 'Could not load surveys.',
          );
        }
      }
    })();
    return () => {
      // Allow a later effect run (retry) to request again.
      cancelled = true;
      requested.delete(key);
    };
  }, [businessReady, rows, key, listRestaurantId, retryTick, isTr]);

  const loadingRows = rows === undefined;
  // Drafts first; otherwise the order of the query (newest first).
  const surveys = useMemo(() => [...(rows ?? [])].sort((a, b) => Number(a.isPublished) - Number(b.isPublished)), [rows]);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [confirmEl, askConfirm] = useConfirmDialog();
  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  const moduleOffIds = useMemo(
    () => new Set(restaurants.filter((r) => !r.surveysEnabled).map((r) => r.id)),
    [restaurants],
  );
  const activeRestaurant = restaurants.find((r) => r.id === activeRestaurantId) ?? null;
  // The business the "new survey" links and the template suggestions refer to:
  // always the switcher's business, also while "All businesses" is shown.
  const targetRestaurant = activeRestaurant ?? restaurants[0] ?? null;
  // "New survey" is blocked when the target business has the module off.
  const moduleOff = targetRestaurant ? !targetRestaurant.surveysEnabled : false;
  const moduleOffMessage = (names: string) =>
    isTr
      ? `Anketler ${names} için kapalı. Mevcut anketler korunur; yeni anket yayınlanamaz ve yayındaki linkler yanıt toplamaz.`
      : `Surveys are off for ${names}. Existing surveys are kept, but new surveys can't be published and live links stop collecting answers.`;
  // Banner: the shown business, or every business with the module off.
  const disabledNames = restaurants
    .filter((r) => !r.surveysEnabled && (!listRestaurantId || r.id === listRestaurantId))
    .map((r) => r.name)
    .join(', ');

  const newBase = `/${locale}/dashboard/surveys/new`;
  const businessQuery = targetRestaurant
    ? `restaurantId=${encodeURIComponent(targetRestaurant.id)}`
    : '';
  const newSurveyHref = businessQuery ? `${newBase}?${businessQuery}` : newBase;
  const detailHref = (id: string, tab?: string) =>
    `/${locale}/dashboard/surveys/${id}${tab ? `?tab=${tab}` : ''}`;

  // A survey can sit in two cached lists (its business and "All businesses"):
  // a change is applied to every list that holds it.
  const patchRow = useCallback((id: string, fn: (r: SurveyListRow) => SurveyListRow) => {
    setCache((prev) => {
      const next: Record<string, SurveyListRow[]> = {};
      for (const [k, list] of Object.entries(prev)) {
        next[k] = list.map((r) => (r.id === id ? fn(r) : r));
      }
      return next;
    });
  }, []);

  async function handleCopy(row: SurveyListRow) {
    const ok = await copyText(surveyPublicUrl(publicBaseUrl, row.slug));
    if (!ok) {
      setError(
        isTr
          ? 'Link kopyalanamadı. Tarayıcınız panoya erişime izin vermiyor olabilir.'
          : "Couldn't copy the link. Your browser may be blocking clipboard access.",
      );
      return;
    }
    setCopiedId(row.id);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopiedId(null), 1500);
  }

  async function setPublished(row: SurveyListRow, publish: boolean) {
    if (busyId) return;
    setBusyId(row.id);
    setError(null);
    setNotice(null);
    const before = { isPublished: row.isPublished, publishedAt: row.publishedAt };
    let leaving = false;
    // Taking it down shows at once and a failure puts it back. Publishing keeps
    // its spinner until the share screen opens.
    if (!publish) patchRow(row.id, (r) => ({ ...r, isPublished: false, publishedAt: null }));
    try {
      const res = await fetch(`/api/surveys/${row.id}/publish`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ publish }),
      });
      if (!res.ok) {
        patchRow(row.id, (r) => ({ ...r, ...before }));
        setError(await readSurveyApiError(res, locale));
        return;
      }
      const json = (await res.json().catch(() => null)) as {
        survey?: { isPublished?: boolean; publishedAt?: string | null };
      } | null;
      if (publish) {
        leaving = true;
        router.push(`/${locale}/dashboard/surveys/${row.id}?tab=share&new=1`);
        return;
      }
      if (json?.survey) {
        patchRow(row.id, (r) => ({ ...r, isPublished: json.survey?.isPublished ?? false, publishedAt: json.survey?.publishedAt ?? null }));
      }
      setNotice(
        isTr
          ? 'Anket yayından kaldırıldı. Müşteriler linki açınca "şu anda yanıt almıyor" mesajını görür.'
          : 'The survey is no longer live. Customers who open the link will see "not accepting responses right now".',
      );
    } catch {
      patchRow(row.id, (r) => ({ ...r, ...before }));
      setError(connectionErrorMessage(locale));
    } finally {
      if (!leaving) setBusyId(null);
    }
  }

  async function handleDuplicate(row: SurveyListRow) {
    if (busyId) return;
    setBusyId(row.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/surveys/${row.id}/duplicate`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) {
        setError(await readSurveyApiError(res, locale));
        return;
      }
      const json = (await res.json().catch(() => null)) as { survey?: { id?: string } } | null;
      if (json?.survey?.id) {
        router.push(`/${locale}/dashboard/surveys/${json.survey.id}/edit`);
        return;
      }
      setNotice(isTr ? 'Kopya oluşturuldu.' : 'Copy created.');
      // The copy belongs in several lists: drop them all and reload this one.
      setCache({});
      requestedRef.current.clear();
      setRetryTick((n) => n + 1);
    } catch {
      setError(connectionErrorMessage(locale));
    } finally {
      setBusyId(null);
    }
  }

  function askDelete(row: SurveyListRow) {
    const n = row._count.responses;
    askConfirm({
      title: isTr ? 'Bu anket silinsin mi?' : 'Delete this survey?',
      body: isTr
        ? `Anket${n > 0 ? ` ve ${n} yanıtı` : ''} kalıcı olarak silinir. Linki ve QR kodu çalışmayı bırakır.`
        : `The survey${n > 0 ? ` and its ${n} ${n === 1 ? 'response' : 'responses'}` : ''} will be deleted for good. Its link and QR code stop working.`,
      variant: 'danger',
      confirmLabel: isTr ? 'Sil' : 'Delete',
      cancelLabel: isTr ? 'Vazgeç' : 'Cancel',
      onConfirm: async () => {
        setBusyId(row.id);
        setError(null);
        setNotice(null);
        try {
          const res = await fetch(`/api/surveys/${row.id}`, {
            method: 'DELETE',
            credentials: 'include',
          });
          if (!res.ok) {
            setError(await readSurveyApiError(res, locale));
            return;
          }
          setCache((prev) => {
            const next: Record<string, SurveyListRow[]> = {};
            for (const [k, list] of Object.entries(prev)) {
              next[k] = list.filter((r) => r.id !== row.id);
            }
            return next;
          });
          setNotice(isTr ? 'Anket silindi.' : 'Survey deleted.');
        } catch {
          setError(connectionErrorMessage(locale));
        } finally {
          setBusyId(null);
        }
      },
    });
  }

  const totals = useMemo(
    () => ({
      total: surveys.length,
      live: surveys.filter((s) => s.isPublished).length,
      responses: surveys.reduce((sum, s) => sum + s._count.responses, 0),
    }),
    [surveys],
  );

  const summaryLine = isTr
    ? `${totals.total} anket, ${totals.live} yayında, ${totals.responses} yanıt`
    : `${totals.total} ${totals.total === 1 ? 'survey' : 'surveys'}, ${totals.live} live, ${totals.responses} ${totals.responses === 1 ? 'response' : 'responses'}`;

  const newSurveyLabel = isTr ? 'Yeni anket' : 'New survey';
  const shell = 'mx-auto max-w-[1440px] px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4';

  // ─── No business at all ──────────────────────────────────────────────
  if (restaurants.length === 0) {
    return (
      <div className={shell}>
        <PageHeader title={isTr ? 'Anketler' : 'Surveys'} />
        <section className="bz-card p-5 sm:p-6">
          <EmptyState
            title={isTr ? 'Önce bir işletme ekleyin' : 'Add a business first'}
            action={
              <Link href={`/${locale}/dashboard/restaurants`} className="bz-btn-primary">
                {isTr ? 'İşletmelere git' : 'Go to businesses'}
              </Link>
            }
          />
        </section>
      </div>
    );
  }

  const empty = !loadingRows && surveys.length === 0;
  const canCreate = canWrite && !moduleOff;

  return (
    <div className={shell}>
      <PageHeader
        title={isTr ? 'Anketler' : 'Surveys'}
        subtitle={loadingRows ? '\u00a0' : empty ? undefined : summaryLine}
        actions={
          canCreate && !empty ? (
            <Link href={newSurveyHref} className="bz-btn-primary">
              <Plus size={17} aria-hidden="true" />
              {newSurveyLabel}
            </Link>
          ) : undefined
        }
      />

      {multiBusiness && (
        <Segmented
          fill
          ariaLabel={isTr ? 'Gösterilen işletmeler' : 'Businesses shown'}
          value={scope}
          onChange={setScope}
          items={[
            { id: 'business', label: isTr ? 'Bu işletme' : 'This business' },
            { id: 'all', label: isTr ? 'Tüm işletmeler' : 'All businesses' },
          ]}
          className="mb-3"
        />
      )}

      {(error || notice) && (
        <p role={error ? 'alert' : 'status'} className={`mb-3 px-1 text-[14px] leading-[1.5] ${error ? 'text-pn-negative' : 'text-pn-ink'}`}>
          {error ?? notice}
        </p>
      )}

      {loadError && loadingRows ? (
        <ErrorState
          title={loadError}
          retryLabel={isTr ? 'Yeniden dene' : 'Try again'}
          onRetry={() => {
            setLoadError(null);
            setRetryTick((n) => n + 1);
          }}
        />
      ) : loadingRows ? (
        <SurveyRowsSkeleton />
      ) : empty ? (
        <section className="bz-card p-5 sm:p-6">
          <EmptyState
            title={isTr ? 'Henüz anket yok' : 'No surveys yet'}
            body={
              canCreate
                ? isTr
                  ? 'Sorular hazır. Birini seçin, link ya da QR ile paylaşın.'
                  : 'The questions are ready. Pick a survey and share it by link or QR.'
                : undefined
            }
            action={
              canCreate ? (
                <Link href={newSurveyHref} className="bz-btn-primary">
                  {isTr ? 'Hazır anket seç' : 'Pick a ready survey'}
                </Link>
              ) : undefined
            }
          />
        </section>
      ) : (
        <ul className="bz-card pn-list px-5 py-2 sm:px-6">
          {surveys.map((row) => {
            const rowOff = moduleOffIds.has(row.restaurantId);
            const busy = busyId === row.id;
            const copied = copiedId === row.id;
            const answers = row._count.responses;
            const stamp = row.latestResponseAt ? formatStampInTimeZone(row.latestResponseAt, locale) : '';
            const state = !row.isActive
              ? { text: isTr ? 'Pasif' : 'Inactive', tone: 'text-pn-warn' }
              : row.isPublished
                ? { text: isTr ? 'Yayında' : 'Live', tone: 'text-pn-positive' }
                : { text: isTr ? 'Taslak' : 'Draft', tone: '' };
            const questions = isTr
              ? `${row._count.questions} soru`
              : `${row._count.questions} ${row._count.questions === 1 ? 'question' : 'questions'}`;
            const answersText = isTr ? `${answers} yanıt` : `${answers} ${answers === 1 ? 'response' : 'responses'}`;
            const act = row.isPublished
              ? { label: copied ? (isTr ? 'Kopyalandı' : 'Copied') : isTr ? 'Linki kopyala' : 'Copy link', run: () => void handleCopy(row), off: false }
              : canWrite
                ? { label: isTr ? 'Yayınla' : 'Publish', run: () => void setPublished(row, true), off: busy || rowOff }
                : null;
            return (
              <li key={row.id} className="pn-list-row relative !gap-3 sm:!gap-6">
                <div className="min-w-0 flex-1">
                  {/* The title link covers the whole row; the buttons sit above it. */}
                  <Link
                    href={detailHref(row.id)}
                    className="block truncate text-[15px] leading-[1.4] text-pn-ink after:absolute after:-inset-x-3 after:inset-y-0 after:rounded-[16px] after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-pn-ink"
                  >
                    {row.title}
                  </Link>
                  <p className="truncate text-[13px] leading-[1.45] text-pn-muted">
                    <span className={state.tone}>{state.text}</span>
                    {/* Answers stand in their own column from md up. */}
                    <span className={answers > 0 ? 'max-md:hidden' : ''}>{`, ${questions}`}</span>
                    {answers > 0 && <span className="md:hidden">{`, ${answersText}${stamp ? (isTr ? `, son yanıt ${stamp}` : `, last answer ${stamp}`) : ''}`}</span>}
                    {!listRestaurantId && multiBusiness && `, ${row.restaurant.name}`}
                  </p>
                </div>

                <p className="hidden w-[190px] shrink-0 text-right leading-[1.45] md:block">
                  <span className="block text-[15px] tabular-nums text-pn-ink">{answers > 0 ? answersText : isTr ? 'Yanıt yok' : 'No answers'}</span>
                  {stamp && <span className="block text-[13px] text-pn-muted">{isTr ? `Son yanıt ${stamp}` : `Last answer ${stamp}`}</span>}
                </p>

                <div className="relative z-10 flex shrink-0 items-center gap-1">
                  {act && (
                    <button
                      type="button"
                      onClick={act.run}
                      disabled={act.off}
                      aria-busy={(busy && !row.isPublished) || undefined}
                      title={!row.isPublished && rowOff ? moduleOffMessage(row.restaurant.name) : undefined}
                      aria-label={`${act.label}: ${row.title}`}
                      className="bz-btn min-w-[136px] max-sm:hidden"
                    >
                      {busy && !row.isPublished && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                      {act.label}
                    </button>
                  )}
                  <PulseMenu
                    trigger={
                      <button type="button" className="pn-quiet-btn -mr-2.5" aria-label={isTr ? `${row.title} için diğer işlemler` : `More for ${row.title}`}>
                        <MoreHorizontal size={19} aria-hidden="true" />
                      </button>
                    }
                    className={`min-w-[220px] ${MENU_TOUCH}`}
                  >
                    {/* On a phone the row has no room for its button: it is here. */}
                    {act && (
                      <PulseMenuItem
                        icon={row.isPublished ? copied ? <Check size={16} /> : <Link2 size={16} /> : <Send size={16} />}
                        disabled={act.off}
                        onSelect={act.run}
                      >
                        {act.label}
                      </PulseMenuItem>
                    )}
                    {(answers > 0 || !canWrite) && (
                      <PulseMenuItem icon={<BarChart3 size={16} />} onSelect={() => router.push(detailHref(row.id, 'results'))}>
                        {isTr ? 'Sonuçları aç' : 'Open results'}
                      </PulseMenuItem>
                    )}
                    {canWrite && (
                      <>
                        <PulseMenuItem icon={<Pencil size={16} />} onSelect={() => router.push(`/${locale}/dashboard/surveys/${row.id}/edit`)}>
                          {isTr ? 'Düzenle' : 'Edit'}
                        </PulseMenuItem>
                        <PulseMenuItem icon={<Copy size={16} />} disabled={rowOff || busy} onSelect={() => void handleDuplicate(row)}>
                          {isTr ? 'Kopyasını oluştur' : 'Duplicate'}
                        </PulseMenuItem>
                        {row.isPublished && (
                          <PulseMenuItem icon={<EyeOff size={16} />} disabled={busy} onSelect={() => void setPublished(row, false)}>
                            {isTr ? 'Yayından kaldır' : 'Unpublish'}
                          </PulseMenuItem>
                        )}
                        <PulseMenuDivider />
                        <PulseMenuItem icon={<Trash2 size={16} />} danger disabled={busy} onSelect={() => askDelete(row)}>
                          {isTr ? 'Sil' : 'Delete'}
                        </PulseMenuItem>
                      </>
                    )}
                  </PulseMenu>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* What the module costs, or that it is off: one quiet line at the end. */}
      {disabledNames ? (
        <PlanLockedNotice
          module="surveys"
          locale={locale}
          variant="inline"
          surface="white"
          businessName={disabledNames}
          note={
            isTr
              ? 'Mevcut anketler korunur; yayındaki linkler bu sürede yanıt toplamaz.'
              : 'Existing surveys are kept; live links do not collect answers meanwhile.'
          }
          className="mt-3"
        />
      ) : (
        <ModuleTrialNote module="surveys" locale={locale} className="mt-6 px-1" />
      )}

      {/* Screen-reader announcement for "link copied". */}
      <span className="sr-only" role="status" aria-live="polite">
        {copiedId ? (isTr ? 'Link kopyalandı' : 'Link copied') : ''}
      </span>
      {confirmEl}
    </div>
  );
}

/** Rows of the list while another business's surveys load. `loading.tsx` draws the same. */
function SurveyRowsSkeleton() {
  return (
    <ul className="bz-card pn-list px-5 py-2 sm:px-6" aria-busy="true">
      {[0, 1, 2].map((i) => (
        <li key={i} className="pn-list-row !gap-6">
          <span className="block min-w-0 flex-1 space-y-2">
            <span className="bz-skeleton block h-4 w-56 max-w-full" />
            <span className="bz-skeleton block h-3 w-32" />
          </span>
          <span className="bz-skeleton hidden h-11 w-[136px] !rounded-full sm:block" />
        </li>
      ))}
    </ul>
  );
}
