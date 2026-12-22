'use client';

// Denetim Merkezi — owner denetim detayı (spec §3.2).
//
// Sunucudan gelir (ilk boyamada iskelet yok). Başlık + (yanıt varsa) "Sonuçlar" +
// "Düzenle" + menü; altında iki sütun: solda son yanıtlar ve maddeler, sağda
// paylaşım kartı (telefonda paylaşım kartı üstte). Yayınla / yeniden başlat /
// linki kopyala yalnız paylaşım kartındadır (başlıkta ikinci bir kopyası yok).
// Arşivlenmiş denetimde ve salt-okunur üyede link kartı yoktur, tek sütun kalır.

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowUpRight,
  Copy as CopyIcon,
  Download,
  MoreHorizontal,
  Pause,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  AlertBanner,
  Badge,
  PageHeader,
  PulseMenu,
  PulseMenuDivider,
  PulseMenuItem,
  useConfirmDialog,
} from '@/components/ui';
import type { Locale } from '@/lib/translations';
import type { AuditDetail } from '@/lib/audits/queries';
import { humanQuestionType } from '@/lib/audits/kind';
import { parseAuditErrorResponse, summarizeAuditError } from '@/lib/audits/error-humanizer';
import ShareLinksPanel, { SHARE_CARD_ID } from './ShareLinksPanel';
import { useShareLinks } from './useShareLinks';
import {
  deleteConfirmCopy,
  formatResponseStamp,
  itemsCount,
  itemsHeading,
  kindLabel,
  pauseConfirmCopy,
  responsesCount,
  restoreConfirmCopy,
  statusLabel,
} from './audit-ui';

interface Props {
  locale: Locale;
  detail: AuditDetail;
  appUrl: string;
  /** Salt-okunur (viewer) ekip üyesi false → yazma düğmeleri ve link kartı yok. */
  canWrite: boolean;
}

const QUESTION_PREVIEW = 8;

/** Paneldeki tüm kaydırılabilir üst öğeleri (ve sayfayı) en başa alır. */
function resetPanelScroll() {
  let el: HTMLElement | null = document.getElementById('panel-main-content');
  while (el) {
    const overflowY = window.getComputedStyle(el).overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollTop !== 0) el.scrollTop = 0;
    el = el.parentElement;
  }
  window.scrollTo(0, 0);
}

export default function AuditDetailClient({ locale, detail, appUrl, canWrite }: Props) {
  const isTr = locale === 'tr';
  const router = useRouter();
  const searchParams = useSearchParams();
  const { template, recentResponses } = detail;
  const archived = template.status === 'archived';
  const live = template.status === 'live';
  const hasResponses = template._count.responses > 0;
  const justCreated = searchParams.get('share') === '1' && !archived && canWrite;

  const base = `/${locale}/dashboard/audits`;
  const resultsHref = `${base}/${template.id}/results`;
  const editHref = `${base}/${template.id}/edit`;
  const csvHref = `/api/restaurants/${template.restaurantId}/audits/templates/${template.id}/responses/export`;
  const api = `/api/restaurants/${template.restaurantId}/audits/templates/${template.id}`;

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Düzenleme ekranı kaydedince `?saved=1` ile döner: bir kez "Kaydedildi." göster,
  // sonra adresten kaldır (yenilemede eski bir kayıt bildirimi tekrar çıkmasın).
  const justSaved = searchParams.get('saved') === '1';

  // Oluşturucudan gelince sayfa en üstten açılsın. Masaüstünde kabuğun kendi kaydırma
  // alanı var; Next.js yönlendirmede onu sıfırlamaz → paylaşım kartı ekran dışında kalırdı.
  useEffect(() => {
    if (justCreated || justSaved) resetPanelScroll();
  }, [justCreated, justSaved]);

  useEffect(() => {
    if (!justSaved) return;
    setNotice(isTr ? 'Kaydedildi.' : 'Saved.');
    const params = new URLSearchParams(window.location.search);
    params.delete('saved');
    const qs = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
  }, [justSaved, isTr]);
  const [showAll, setShowAll] = useState(false);
  const [confirmEl, askConfirm] = useConfirmDialog();
  const busyRef = useRef(false);

  const controller = useShareLinks({
    restaurantId: template.restaurantId,
    templateId: template.id,
    kind: template.kind,
    locale,
    // Salt-okunur üyeler link almaz → hook ilk çekimi yapmasın.
    initialLinks: canWrite ? detail.assignments : [],
    isPublished: template.isPublished,
    onPublished: () => router.refresh(),
  });

  // Fork kaynağı hâlâ yayında + yanıt yok (reset rotasının kuralı).
  const canRestore =
    canWrite &&
    !archived &&
    !!template.forkedFromId &&
    !!template.forkedFrom?.isPublished &&
    !!template.forkedFrom?.isActive &&
    !hasResponses;

  async function run(
    fn: () => Promise<Response>,
    onOk: (res: Response) => void | Promise<void>,
  ): Promise<void> {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const res = await fn();
      if (!res.ok) {
        const parsed = await parseAuditErrorResponse(res, locale);
        setError(summarizeAuditError(parsed));
        return;
      }
      await onOk(res);
    } catch {
      setError(isTr ? 'Bağlantı hatası' : 'Connection error');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function handleDuplicate() {
    void run(
      () => fetch(`${api}/duplicate`, { method: 'POST' }),
      async (res) => {
        const json = (await res.json().catch(() => ({}))) as { data?: { id?: string } };
        if (json.data?.id) router.push(`${base}/${json.data.id}`);
        else router.refresh();
      },
    );
  }

  function askPause() {
    const copy = pauseConfirmCopy(locale);
    askConfirm({
      title: copy.title,
      body: copy.body,
      variant: 'danger',
      confirmLabel: copy.confirm,
      cancelLabel: isTr ? 'Vazgeç' : 'Cancel',
      onConfirm: () =>
        run(
          () =>
            fetch(api, {
              method: 'PATCH',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ publish: false }),
            }),
          () => {
            setNotice(isTr ? 'Denetim duraklatıldı.' : 'Audit paused.');
            router.refresh();
          },
        ),
    });
  }

  function askRestore() {
    const copy = restoreConfirmCopy(locale);
    askConfirm({
      title: copy.title,
      body: copy.body,
      variant: 'danger',
      confirmLabel: copy.confirm,
      cancelLabel: isTr ? 'Vazgeç' : 'Cancel',
      onConfirm: () =>
        run(
          () => fetch(`${api}/reset`, { method: 'POST' }),
          () => {
            setNotice(
              isTr
                ? "Hazır şablona dönüldü. Denetim duraklatıldı; hazır olunca 'Yeniden başlat'a basın."
                : "Restored the ready-made version. The audit is paused; press 'Restart' when ready.",
            );
            router.refresh();
          },
        ),
    });
  }

  function askDelete() {
    const copy = deleteConfirmCopy(hasResponses, locale);
    askConfirm({
      title: copy.title,
      body: copy.body,
      variant: 'danger',
      confirmLabel: copy.confirm,
      cancelLabel: isTr ? 'Vazgeç' : 'Cancel',
      onConfirm: () =>
        run(
          () => fetch(api, { method: 'DELETE' }),
          () => {
            router.push(base);
          },
        ),
    });
  }

  const heading = itemsHeading(template.kind, locale);
  const visibleQuestions = showAll ? template.questions : template.questions.slice(0, QUESTION_PREVIEW);

  const showShare = canWrite && !archived;
  const itemsMeta = [
    kindLabel(template.kind, locale),
    itemsCount(template.questions.length, locale, template.kind),
    template.passingScore != null
      ? isTr
        ? `geçme puanı ${template.passingScore}`
        : `pass mark ${template.passingScore}`
      : null,
  ]
    .filter(Boolean)
    .join(', ');

  const itemsCard = (
    <section aria-labelledby="audit-items-h" className="bz-card p-5 sm:p-6">
      <h2 id="audit-items-h" className="pn-card-title">
        {heading}
      </h2>
      <p className="mt-1 text-[13px] text-[#737373]">{itemsMeta}</p>
      {template.questions.length === 0 ? (
        <p className="mt-5 text-[14px] text-[#525252]">
          {isTr ? 'Henüz madde yok.' : 'No items yet.'}{' '}
          {canWrite && !archived && (
            <Link href={editHref} className="font-medium text-pn-ink underline underline-offset-4">
              {isTr ? 'Madde ekle' : 'Add items'}
            </Link>
          )}
        </p>
      ) : (
        <>
          <ol className="pn-list mt-3">
            {visibleQuestions.map((q, i) => (
              <li key={q.id} className="pn-list-row !items-start">
                <span className="pn-num w-5 shrink-0 pt-px text-[14px] text-[#9A9A9A]" aria-hidden="true">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-[14px] leading-snug text-pn-ink">{q.prompt}</p>
                  <p className="mt-1 text-[13px] text-[#737373]">
                    {humanQuestionType(q.type, locale)}
                    {!q.isRequired && (isTr ? ', zorunlu değil' : ', not required')}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          {template.questions.length > QUESTION_PREVIEW && (
            <button
              type="button"
              className="bz-btn mt-3 min-h-11 sm:min-h-9"
              onClick={() => setShowAll((v) => !v)}
              aria-expanded={showAll}
            >
              {showAll
                ? isTr
                  ? 'Daha az göster'
                  : 'Show less'
                : isTr
                  ? `Tümünü göster (${template.questions.length})`
                  : `Show all (${template.questions.length})`}
            </button>
          )}
        </>
      )}
    </section>
  );

  const responsesCard = (
    <section aria-labelledby="audit-recent-h" className="bz-card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="audit-recent-h" className="pn-card-title">
            {isTr ? 'Son yanıtlar' : 'Recent responses'}
          </h2>
          <p className="mt-1 text-[13px] text-[#737373]">
            {hasResponses
              ? isTr
                ? `Toplam ${responsesCount(template._count.responses, locale)}`
                : `${responsesCount(template._count.responses, locale)} in total`
              : archived
                ? isTr
                  ? 'Bu denetim yanıt almadan arşivlendi.'
                  : 'This audit was archived without responses.'
                : isTr
                  ? 'Henüz yanıt yok. Linki açan kişi listeyi bitirince burada görünür.'
                  : 'No responses yet. They show up here once someone finishes the list.'}
          </p>
        </div>
        {hasResponses && (
          <Link
            href={resultsHref}
            className="pn-arrow-btn shrink-0"
            aria-label={isTr ? 'Bütün yanıtları aç' : 'Open all responses'}
          >
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        )}
      </div>
      {recentResponses.length > 0 && (
        <ul className="pn-list mt-3">
          {recentResponses.map((r) => (
            <li key={r.id}>
              <Link href={`${base}/${template.id}/responses/${r.id}`} className="pn-list-row">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium leading-snug text-pn-ink">
                    {r.respondentName?.trim() || (isTr ? 'İsimsiz' : 'No name')}
                  </span>
                  <span className="mt-0.5 block text-[13px] text-[#737373]">
                    {formatResponseStamp(r.completedAt ?? r.createdAt, locale)}
                  </span>
                </span>
                {template.passingScore != null && r.passed !== null && (
                  <Badge kind={r.passed ? 'ok' : 'danger'} dot={false}>
                    {r.passed ? (isTr ? 'Geçti' : 'Passed') : isTr ? 'Kaldı' : 'Failed'}
                  </Badge>
                )}
                {r.score !== null && (
                  <span className="pn-num shrink-0 text-[18px] text-pn-ink">
                    {Math.round(r.score)}
                    <span className="text-[13px] text-[#9A9A9A]">/100</span>
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
      <PageHeader
        trail={[{ label: isTr ? 'Denetim Merkezi' : 'Audit Center', href: base }]}
        title={template.title}
        badge={
          <Badge
            kind={live ? 'lime' : template.status === 'paused' ? 'warn' : 'ghost'}
            dot={live}
          >
            {statusLabel(template.status, locale)}
          </Badge>
        }
        description={
          template.description ? (
            <span className="whitespace-pre-line break-words">{template.description}</span>
          ) : undefined
        }
        actions={
          hasResponses || canWrite ? (
            <>
              {/* Yanıt yokken sonuç sayfası boş; "Son yanıtlar" kartı bunu zaten söylüyor. */}
              {hasResponses && (
                <Link href={resultsHref} className="bz-btn min-h-11 sm:min-h-9">
                  {isTr ? 'Sonuçlar' : 'Results'}
                </Link>
              )}
              {showShare && (
                <Link href={editHref} className="bz-btn min-h-11 gap-2 sm:min-h-9">
                  <Pencil size={14} aria-hidden="true" />
                  {isTr ? 'Düzenle' : 'Edit'}
                </Link>
              )}

              {canWrite && (
                <PulseMenu
                  trigger={
                    <button
                      type="button"
                      className="bz-btn-icon h-11 w-11 sm:h-9 sm:w-9"
                      aria-label={isTr ? 'Diğer işlemler' : 'More actions'}
                      disabled={busy}
                    >
                      <MoreHorizontal size={18} aria-hidden="true" />
                    </button>
                  }
                >
                  <PulseMenuItem icon={<CopyIcon size={14} />} onSelect={handleDuplicate}>
                    {isTr ? 'Kopyasını oluştur' : 'Duplicate'}
                  </PulseMenuItem>
                  {hasResponses && (
                    <PulseMenuItem
                      icon={<Download size={14} />}
                      onSelect={() => window.location.assign(csvHref)}
                    >
                      {isTr ? 'Tablo olarak indir (CSV)' : 'Download as table (CSV)'}
                    </PulseMenuItem>
                  )}
                  {canRestore && (
                    <PulseMenuItem icon={<RotateCcw size={14} />} onSelect={askRestore}>
                      {isTr ? 'Hazır şablona geri dön' : 'Restore the ready-made version'}
                    </PulseMenuItem>
                  )}
                  {live && (
                    <PulseMenuItem icon={<Pause size={14} />} onSelect={askPause}>
                      {isTr ? 'Duraklat' : 'Pause'}
                    </PulseMenuItem>
                  )}
                  {!archived && (
                    <>
                      <PulseMenuDivider />
                      <PulseMenuItem icon={<Trash2 size={14} />} danger onSelect={askDelete}>
                        {isTr ? 'Sil' : 'Delete'}
                      </PulseMenuItem>
                    </>
                  )}
                </PulseMenu>
              )}
            </>
          ) : undefined
        }
      />

      {error && (
        <AlertBanner kind="danger" onDismiss={() => setError(null)}>
          {error}
        </AlertBanner>
      )}
      {notice && (
        <AlertBanner kind="success" onDismiss={() => setNotice(null)}>
          {notice}
        </AlertBanner>
      )}

      {archived && (
        <AlertBanner kind="info">
          {isTr
            ? 'Bu denetim arşivlendi. Linkler kapandı, yanıtlar korunuyor.'
            : 'This audit is archived. Its links are closed; responses are kept.'}
        </AlertBanner>
      )}

      {justCreated && live && (
        <AlertBanner kind="success">
          {isTr
            ? 'Hazır. Linki kopyalayıp ekibinize gönderin.'
            : 'Ready. Copy the link and send it to your team.'}
        </AlertBanner>
      )}

      <div
        className={
          showShare ? 'grid items-start gap-2.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)]' : undefined
        }
      >
        {showShare && (
          <div className="min-w-0 lg:order-2">
            <ShareLinksPanel
              id={SHARE_CARD_ID}
              controller={controller}
              title={template.title}
              appUrl={appUrl}
              kind={template.kind}
              locale={locale}
              questionCount={template.questions.length}
              autoFocusCopy={justCreated}
              paused={template.status === 'paused'}
              addItemHref={editHref}
            />
          </div>
        )}
        {/* Yanıt varken önce yanıtlar, yokken önce maddeler okunur. */}
        <div className="min-w-0 space-y-2.5 lg:order-1">
          {hasResponses ? (
            <>
              {responsesCard}
              {itemsCard}
            </>
          ) : (
            <>
              {itemsCard}
              {responsesCard}
            </>
          )}
        </div>
      </div>

      {confirmEl}
    </div>
  );
}
