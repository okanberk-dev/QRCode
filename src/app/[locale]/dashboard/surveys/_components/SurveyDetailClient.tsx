'use client';

// Survey detail (CLAUDE.md §42): its state under the title, "Yayınla" beside it
// while it is a draft and the rest in the header's menu (edit, preview, table download, unpublish, duplicate, delete). Two tabs:
// Results and Share. Publishing ends on `SurveyLive`. The preview shows the REAL
// customer screen in a phone frame (no network, no stored session), so a draft
// can be checked without opening a link that is closed.

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { Copy, Download, EyeOff, Loader2, Pencil, Smartphone, Trash2 } from 'lucide-react';
import type { Locale } from '@/lib/translations';
import { Modal, PageHeader, Tabs, useConfirmDialog, type HeaderMoreItem } from '@/components/ui';
import type { PublicSurveyData } from '@/app/s/[slug]/PublicSurveyView';
// The customer screen's stylesheet normally ships with /s/[slug] only (route-
// scoped, CLAUDE.md §40.11). The preview modal renders that screen inside the
// dashboard, so it brings the same sheet along.
import '@/app/s/[slug]/survey.css';
import SurveyShareTab, { SurveyLive } from './SurveyShareTab';
import SurveyResultsTab, { ResultsPeriod, type ResultsRange } from './SurveyResultsTab';
import {
  connectionErrorMessage,
  readSurveyApiError,
  surveyPublicUrl,
  type DetailRestaurant,
  type DetailSurvey,
} from './survey-owner-ui';
import PlanLockedNotice from '@/components/dashboard/plan/PlanLockedNotice';

// The customer view is only needed once the preview opens.
const PublicSurveyView = dynamic(() => import('@/app/s/[slug]/PublicSurveyView'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-pn-ink" role="status">
      <Loader2 size={22} className="animate-spin text-white" aria-hidden="true" />
      <span className="sr-only">…</span>
    </div>
  ),
});

type TabId = 'share' | 'results';

interface Props {
  locale: Locale;
  survey: DetailSurvey;
  restaurant: DetailRestaurant;
  publicBaseUrl: string;
  /** Viewer (read-only team member) = false. The API is the real gate. */
  canWrite: boolean;
  initialTab: TabId;
  /** Arrived right after creating the survey (`?new=1`). */
  justCreated: boolean;
  /** Arrived right after saving an edit (`?saved=1`). */
  justSaved?: boolean;
}

export default function SurveyDetailClient({
  locale,
  survey: initialSurvey,
  restaurant,
  publicBaseUrl,
  canWrite,
  initialTab,
  justCreated,
  justSaved = false,
}: Props) {
  const isTr = locale === 'tr';
  const router = useRouter();
  const [survey, setSurvey] = useState(initialSurvey);
  const [tab, setTab] = useState<TabId>(initialTab);
  const [busy, setBusy] = useState<'publish' | 'duplicate' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(
    justSaved && !justCreated
      ? isTr
        ? 'Değişiklikler kaydedildi.'
        : 'Changes saved.'
      : justCreated && !initialSurvey.isPublished
        ? isTr
          ? 'Taslak kaydedildi. Yayınlayınca müşteriler anketi açabilir.'
          : 'Draft saved. Customers can open the survey once you publish it.'
        : null,
  );
  /** It has just gone live: the code and the link, before anything else. */
  const [live, setLive] = useState(justCreated && initialSurvey.isPublished);
  const [range, setRange] = useState<ResultsRange>('30d');
  const topRef = useRef<HTMLDivElement>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [confirmEl, askConfirm] = useConfirmDialog();

  // Keep the page and the server data in step after `router.refresh()` / a
  // navigation that re-renders this page with a different survey.
  useEffect(() => {
    setSurvey(initialSurvey);
  }, [initialSurvey]);

  const publicUrl = surveyPublicUrl(publicBaseUrl, survey.slug);
  const moduleOff = !restaurant.surveysEnabled;
  const moduleOffText = isTr
    ? `Anketler ${restaurant.name} için kapalı. Mevcut anketler korunur; yeni anket yayınlanamaz ve yayındaki linkler yanıt toplamaz.`
    : `Surveys are off for ${restaurant.name}. Existing surveys are kept, but new surveys can't be published and live links stop collecting answers.`;

  function changeTab(id: string) {
    const next: TabId = id === 'results' ? 'results' : 'share';
    setTab(next);
    // URL only — no server round trip (this page is force-dynamic).
    const params = new URLSearchParams(window.location.search);
    params.set('tab', next);
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
  }

  function closeLive() {
    setLive(false);
    setTab('share');
    window.requestAnimationFrame(() => topRef.current?.scrollIntoView({ block: 'start' }));
    const params = new URLSearchParams(window.location.search);
    params.delete('new');
    const query = params.toString();
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${query ? `?${query}` : ''}`,
    );
  }

  async function setPublished(publish: boolean) {
    if (busy) return;
    setBusy('publish');
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/surveys/${survey.id}/publish`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ publish }),
      });
      if (!res.ok) {
        setError(await readSurveyApiError(res, locale));
        return;
      }
      const json = (await res.json().catch(() => null)) as {
        survey?: { isPublished?: boolean; publishedAt?: string | null };
      } | null;
      setSurvey((prev) => ({
        ...prev,
        isPublished: json?.survey?.isPublished ?? publish,
        publishedAt:
          json?.survey?.publishedAt ?? (publish ? new Date().toISOString() : null),
      }));
      if (publish) {
        setLive(true);
        return;
      }
      setNotice(
        isTr
          ? 'Anket yayından kaldırıldı. Müşteriler linki açınca "şu anda yanıt almıyor" mesajını görür.'
          : 'The survey is no longer live. Customers who open the link will see "not accepting responses right now".',
      );
    } catch {
      setError(connectionErrorMessage(locale));
    } finally {
      setBusy(null);
    }
  }

  async function duplicate() {
    if (busy) return;
    setBusy('duplicate');
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/surveys/${survey.id}/duplicate`, {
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
      setNotice(isTr ? 'Kopya oluşturuldu. Anketler listesinde.' : 'Copy created. Find it in the survey list.');
    } catch {
      setError(connectionErrorMessage(locale));
    } finally {
      setBusy(null);
    }
  }

  function askDelete() {
    const n = survey._count.responses;
    askConfirm({
      title: isTr ? 'Bu anket silinsin mi?' : 'Delete this survey?',
      body: isTr
        ? `Anket${n > 0 ? ` ve ${n} yanıtı` : ''} kalıcı olarak silinir. Linki ve QR kodu çalışmayı bırakır.`
        : `The survey${n > 0 ? ` and its ${n} ${n === 1 ? 'response' : 'responses'}` : ''} will be deleted for good. Its link and QR code stop working.`,
      variant: 'danger',
      confirmLabel: isTr ? 'Sil' : 'Delete',
      cancelLabel: isTr ? 'Vazgeç' : 'Cancel',
      onConfirm: async () => {
        setBusy('delete');
        setError(null);
        try {
          const res = await fetch(`/api/surveys/${survey.id}`, {
            method: 'DELETE',
            credentials: 'include',
          });
          if (!res.ok) {
            setError(await readSurveyApiError(res, locale));
            setBusy(null);
            return;
          }
          router.push(`/${locale}/dashboard/surveys`);
        } catch {
          setError(connectionErrorMessage(locale));
          setBusy(null);
        }
      },
    });
  }

  // The preview is the same component customers get, fed the saved survey.
  const previewSurvey: PublicSurveyData = {
    id: survey.id,
    slug: survey.slug,
    title: survey.title,
    description: survey.description,
    type: survey.type,
    isPublished: survey.isPublished,
    isActive: survey.isActive,
    accentColor: survey.accentColor,
    thankYouMessage: survey.thankYouMessage,
    collectContact: survey.collectContact,
    couponCode: survey.couponCode,
    couponLabel: survey.couponLabel,
    restaurantId: survey.restaurantId,
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      slug: restaurant.slug,
      primaryColor: restaurant.primaryColor,
      isActive: restaurant.isActive,
    },
    questions: survey.questions,
  };

  const answers = survey._count.responses;
  const editHref = `/${locale}/dashboard/surveys/${survey.id}/edit`;
  const more: HeaderMoreItem[] = [
    ...(canWrite ? [{ id: 'edit', label: isTr ? 'Düzenle' : 'Edit', icon: Pencil, href: editHref }] : []),
    { id: 'preview', label: isTr ? 'Önizle' : 'Preview', icon: Smartphone, onSelect: () => setPreviewOpen(true) },
    ...(answers > 0
      ? [{ id: 'table', label: isTr ? 'Tabloyu indir' : 'Download the table', icon: Download, href: `/api/surveys/${survey.id}/export?range=${range}` }]
      : []),
    ...(canWrite
      ? [
          ...(moduleOff ? [] : [{ id: 'copy', label: isTr ? 'Kopyasını oluştur' : 'Duplicate', icon: Copy, busy: busy === 'duplicate', onSelect: () => void duplicate() }]),
          ...(survey.isPublished
            ? [{ id: 'unpublish', label: isTr ? 'Yayından kaldır' : 'Unpublish', icon: EyeOff, busy: busy === 'publish', onSelect: () => void setPublished(false) }]
            : []),
          { id: 'delete', label: isTr ? 'Sil' : 'Delete', icon: Trash2, danger: true, onSelect: askDelete },
        ]
      : []),
  ];
  /** The menu these start from has closed: say that it is happening. */
  const working =
    busy === 'duplicate'
      ? isTr
        ? 'Kopya hazırlanıyor.'
        : 'Making the copy.'
      : busy === 'publish' && survey.isPublished
        ? isTr
          ? 'Yayından kaldırılıyor.'
          : 'Taking it offline.'
        : null;
  const state = survey.isPublished ? (isTr ? 'Yayında' : 'Live') : isTr ? 'Taslak' : 'Draft';
  const questions = survey.questions.length;

  return (
    <div ref={topRef} className="mx-auto max-w-[1440px] scroll-mt-20 px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
      <PageHeader
        trail={[{ label: isTr ? 'Anketler' : 'Surveys', href: `/${locale}/dashboard/surveys` }]}
        title={survey.title}
        subtitle={
          <>
            <span className={survey.isPublished ? 'text-pn-positive' : ''}>{state}</span>
            {isTr
              ? `, ${questions} soru, ${answers} yanıt, ${restaurant.name}`
              : `, ${questions} ${questions === 1 ? 'question' : 'questions'}, ${answers} ${answers === 1 ? 'response' : 'responses'}, ${restaurant.name}`}
          </>
        }
        more={live ? undefined : more}
        actions={
          canWrite && !live && !survey.isPublished ? (
            <button
              type="button"
              onClick={() => void setPublished(true)}
              disabled={busy !== null || moduleOff}
              aria-busy={busy === 'publish' || undefined}
              title={moduleOff ? moduleOffText : undefined}
              className="bz-btn-primary"
            >
              {busy === 'publish' && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              {isTr ? 'Yayınla' : 'Publish'}
            </button>
          ) : undefined
        }
      />

      {(error || notice || working) && (
        <p role={error ? 'alert' : 'status'} className={`mb-3 px-1 text-[14px] leading-[1.5] ${error ? 'text-pn-negative' : 'text-pn-ink'}`}>
          {error ?? notice ?? working}
        </p>
      )}

      {live ? (
        <SurveyLive
          locale={locale}
          survey={survey}
          publicUrl={publicUrl}
          actions={
            <button type="button" className="bz-btn" onClick={closeLive}>
              {isTr ? 'Ankete git' : 'Go to the survey'}
            </button>
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <Tabs
              ariaLabel={isTr ? 'Anket bölümleri' : 'Survey sections'}
              items={[
                { id: 'results', label: isTr ? 'Sonuçlar' : 'Results' },
                { id: 'share', label: isTr ? 'Paylaş' : 'Share' },
              ]}
              active={tab}
              onChange={changeTab}
            />
            {tab === 'results' && answers > 0 && <ResultsPeriod locale={locale} range={range} onRange={setRange} />}
          </div>
          <div
            role="tabpanel"
            aria-label={tab === 'share' ? (isTr ? 'Paylaş' : 'Share') : isTr ? 'Sonuçlar' : 'Results'}
            className="mt-3"
          >
            {tab === 'share' ? (
              <SurveyShareTab locale={locale} survey={survey} publicUrl={publicUrl} />
            ) : (
              <SurveyResultsTab locale={locale} survey={survey} publicUrl={publicUrl} range={range} onRange={setRange} />
            )}
          </div>
        </>
      )}

      {moduleOff && (
        <PlanLockedNotice
          module="surveys"
          locale={isTr ? 'tr' : 'en'}
          variant="inline"
          surface="white"
          businessName={restaurant.name}
          note={
            isTr
              ? 'Mevcut anketler korunur; yayındaki linkler bu sürede yanıt toplamaz.'
              : 'Existing surveys are kept; live links do not collect answers meanwhile.'
          }
          className="mt-3"
        />
      )}

      {previewOpen && (
        <Modal onClose={() => setPreviewOpen(false)} size={420} title={isTr ? 'Müşterinin göreceği ekran' : 'What customers will see'}>
          <div className="mx-auto aspect-[9/16] w-full max-w-[360px] overflow-hidden rounded-[32px] border-8 border-pn-ink bg-pn-ink">
            <PublicSurveyView survey={previewSurvey} preview={{}} />
          </div>
          <p className="mt-3 text-center text-[13px] text-pn-muted">{isTr ? 'Buradaki yanıtlar kaydedilmez.' : 'Answers given here are not saved.'}</p>
        </Modal>
      )}
      {confirmEl}
    </div>
  );
}
