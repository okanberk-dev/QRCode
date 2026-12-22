'use client';

// Denetim Merkezi — paylaşım linki kartı (eski "Atama" akışının yerine, spec §3.3).
//
// Tek bileşen iki yerde kullanılır: detay sayfasında kart olarak, listedeki
// `ShareLinksModal` içinde düz. Veriyi ve eylemleri `useShareLinks` denetleyicisi
// verir; burası yalnız sunar. Yalnız yazma yetkisi olanlara ve arşivlenmemiş
// denetimlere mount edilir (salt-okunur üyeler link token'ı hiç almaz).

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  Download,
  Link2,
  Mail,
  MessageCircle,
  Plus,
  Share2,
} from 'lucide-react';
import { AlertBanner, APSwitch, Badge, Field, useConfirmDialog } from '@/components/ui';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import { QrGlyph } from '@/components/panel/qr/QrGlyph';
import { safeQrFileName } from '@/components/panel/qr/qr-shared';
import type { AuditAssignmentRow } from '@/lib/audits/queries';
import type { AuditKind } from '@/lib/audits/kind';
import { isReusable, isUsedUp } from '@/lib/audits/assignment-state';
import { defaultOnceForKind } from '@/lib/audits/wizard-state';
import {
  buildMailtoHref,
  buildShareUrl,
  buildWhatsAppHref,
  responsesCount,
  revokeLinkConfirmCopy,
  shareLinkLabel,
  type UiLocale,
} from './audit-ui';
import Disclosure from './Disclosure';
import type { ShareLinksController } from './useShareLinks';

/** Kopyala düğmesinin sabit id'si. */
export const SHARE_COPY_BUTTON_ID = 'audit-share-copy';
/** Detay sayfasındaki paylaşım kartının sabit id'si. */
export const SHARE_CARD_ID = 'audit-share-card';

export interface ShareLinksPanelProps {
  controller: ShareLinksController;
  /** Denetim başlığı — paylaşım metninde ("Başlık: link"). */
  title: string;
  appUrl: string;
  kind: AuditKind;
  locale: UiLocale;
  /** Taslakta 0 madde varsa yayınla düğmesi kapalı ("Önce madde ekle"). */
  questionCount: number;
  /** `card`: detay sayfasında çerçeveli; `plain`: modal içinde. */
  variant?: 'card' | 'plain';
  /** Varsayılan link görünür olunca Kopyala düğmesine odaklan (`?share=1`, modal). */
  autoFocusCopy?: boolean;
  /** Daha önce yayınlanıp duraklatılmış denetim: düğme "Yeniden başlat" der. */
  paused?: boolean;
  /** Verilirse "Önce madde ekle" bu adrese giden bağlantı olur (detay sayfası). */
  addItemHref?: string;
  id?: string;
}

/** Panoya kopyalar; olmazsa kutuyu seçili bırakır (kullanıcı Ctrl/Cmd+C ile kopyalar). */
async function copyToClipboard(text: string, input: HTMLInputElement | null): Promise<'copied' | 'selected'> {
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    /* izin yok / güvenli bağlam değil → eski yol */
  }
  if (input) {
    input.focus();
    input.select();
    try {
      if (document.execCommand('copy')) return 'copied';
    } catch {
      /* ignore */
    }
  }
  return 'selected';
}

export default function ShareLinksPanel({
  controller,
  title,
  appUrl,
  kind,
  locale,
  questionCount,
  variant = 'card',
  autoFocusCopy = false,
  paused = false,
  addItemHref,
  id,
}: ShareLinksPanelProps) {
  const isTr = locale === 'tr';
  const baseId = useId();
  const othersId = `${baseId}-others`;
  const newId = `${baseId}-new`;
  const headingId = `${baseId}-h`;

  const { published, links, loading, busy, error, defaultLink, others } = controller;

  const inputRef = useRef<HTMLInputElement>(null);
  const copyBtnRef = useRef<HTMLButtonElement>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [manualHint, setManualHint] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);
  const [othersOpen, setOthersOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newOnce, setNewOnce] = useState(() => defaultOnceForKind(kind));
  const [live, setLive] = useState('');
  const [confirmEl, askConfirm] = useConfirmDialog();

  // `navigator.share` yalnız mount'tan sonra okunur (SSR/hidrasyon uyumu).
  useEffect(() => {
    setCanNativeShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  // Tür değişince (ör. ilk seçenekli soru eklenince) anahtarın varsayılanı da değişir;
  // yalnız kullanıcı henüz dokunmadıysa — form kapalıyken senkron tut.
  useEffect(() => {
    if (!newOpen) setNewOnce(defaultOnceForKind(kind));
  }, [kind, newOpen]);

  const defaultUrl = defaultLink?.token ? buildShareUrl(appUrl, defaultLink.token) : '';

  useEffect(() => {
    // preventScroll: sayfa zaten başta; odak kayması paneli ekran dışına itmesin.
    if (autoFocusCopy && defaultUrl) copyBtnRef.current?.focus({ preventScroll: true });
  }, [autoFocusCopy, defaultUrl]);

  async function copy(linkId: string, url: string, input: HTMLInputElement | null) {
    const result = await copyToClipboard(url, input);
    if (result === 'copied') {
      setManualHint(false);
      setCopiedId(linkId);
      setLive(isTr ? 'Link kopyalandı.' : 'Link copied.');
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedId((c) => (c === linkId ? null : c)), 2000);
    } else {
      setManualHint(true);
      setLive(isTr ? 'Link seçildi. Kopyalamak için Ctrl+C veya Cmd+C tuşlarına basın.' : 'Link selected. Press Ctrl+C or Cmd+C to copy.');
    }
  }

  async function nativeShare(url: string) {
    try {
      await navigator.share({ title, text: title, url });
    } catch {
      /* kullanıcı paylaşımı kapattı */
    }
  }

  function askRevoke(link: AuditAssignmentRow) {
    const copy = revokeLinkConfirmCopy(locale);
    askConfirm({
      title: copy.title,
      body: copy.body,
      variant: 'danger',
      confirmLabel: copy.confirm,
      cancelLabel: isTr ? 'Vazgeç' : 'Cancel',
      onConfirm: async () => {
        const ok = await controller.revokeLink(link.id);
        if (ok) setLive(isTr ? 'Link kapatıldı.' : 'Link closed.');
      },
    });
  }

  async function submitNew(e: React.FormEvent) {
    e.preventDefault();
    const ok = await controller.createLink({ name: newName, once: newOnce });
    if (ok) {
      setNewName('');
      setNewOpen(false);
      setOthersOpen(true);
      setLive(isTr ? 'Yeni link oluşturuldu.' : 'New link created.');
    }
  }

  const sectionCls =
    variant === 'card' ? 'bz-card space-y-4 p-5 sm:p-6' : 'space-y-4';
  const showHeading = variant === 'card';

  // Ekran okuyucu bildirimi; kartın en üstünde durur ki altta boşluk bırakmasın.
  const statusLine = (
    <p role="status" aria-live="polite" className="sr-only">
      {live}
    </p>
  );

  // ─── Yayında değil ────────────────────────────────────────────────────
  if (!published) {
    return (
      <section id={id} aria-labelledby={showHeading ? headingId : undefined} className={sectionCls}>
        <div>
          {showHeading && (
            <h2 id={headingId} className="pn-card-title">
              {isTr ? 'Paylaşım linki' : 'Share link'}
            </h2>
          )}
          <p className={`text-[14px] leading-relaxed text-[#525252] ${showHeading ? 'mt-1' : ''}`}>
            {paused
              ? isTr
                ? 'Bu denetim duraklatıldı. Yeniden başlatınca linkler yine çalışır.'
                : 'This audit is paused. Links work again once you restart it.'
              : isTr
                ? 'Bu denetim yayında değil. Yayınlayınca linki hazır olur.'
                : 'This audit is not live. Its link is ready once you publish it.'}
          </p>
          {statusLine}
        </div>
        {error && (
          <AlertBanner kind="danger" onDismiss={controller.clearError}>
            {error}
          </AlertBanner>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="bz-btn-primary min-h-11 sm:min-h-0"
            onClick={() => void controller.publishAndGetLink()}
            disabled={busy !== null || questionCount === 0}
          >
            {busy === 'publish'
              ? isTr
                ? 'Yayınlanıyor'
                : 'Publishing'
              : paused
                ? isTr
                  ? 'Yeniden başlat'
                  : 'Restart'
                : isTr
                  ? 'Yayınla ve linki al'
                  : 'Publish and get link'}
          </button>
          {questionCount === 0 &&
            (addItemHref ? (
              <Link
                href={addItemHref}
                className="inline-flex min-h-11 items-center text-[13px] font-medium text-pn-ink underline underline-offset-2 sm:min-h-0"
              >
                {isTr ? 'Önce madde ekle' : 'Add an item first'}
              </Link>
            ) : (
              <span className="text-[13px] text-[#737373]">
                {isTr ? 'Önce madde ekleyin.' : 'Add an item first.'}
              </span>
            ))}
        </div>
      </section>
    );
  }

  // ─── Yayında ──────────────────────────────────────────────────────────
  const noDefault = !defaultLink;

  return (
    <section id={id} aria-labelledby={showHeading ? headingId : undefined} className={sectionCls}>
      <div>
        {showHeading && (
          <h2 id={headingId} className="pn-card-title">
            {isTr ? 'Paylaşım linki' : 'Share link'}
          </h2>
        )}
        <p className={`text-[13px] leading-relaxed text-[#737373] ${showHeading ? 'mt-1' : ''}`}>
          {isTr
            ? 'Linki açan herkes denetimi telefonundan doldurur, giriş gerekmez.'
            : 'Anyone with this link fills the audit on their phone, no login needed.'}
        </p>
        {statusLine}
      </div>

      {error && (
        <AlertBanner kind="danger" onDismiss={controller.clearError}>
          {error}
        </AlertBanner>
      )}

      {loading && links === null ? (
        <div className="space-y-2" aria-hidden="true">
          <SkBox className="h-11 w-full" />
          <SkBox className="h-9 w-2/3" />
        </div>
      ) : noDefault ? (
        <div className="space-y-2">
          <button
            type="button"
            className="bz-btn-primary min-h-11 sm:min-h-0"
            onClick={() => void controller.createLink({ once: false })}
            disabled={busy !== null}
          >
            <Link2 size={14} aria-hidden="true" />
            {busy === 'create' ? (isTr ? 'Oluşturuluyor' : 'Creating') : isTr ? 'Link oluştur' : 'Create link'}
          </button>
          <p className="text-[13px] text-[#737373]">
            {isTr
              ? 'Link oluşturunca kopyalayıp ekibinize gönderebilirsiniz.'
              : 'Once the link exists, copy it and send it to your team.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex gap-2">
            <input
              ref={inputRef}
              readOnly
              value={defaultUrl}
              onFocus={(e) => e.currentTarget.select()}
              aria-label={isTr ? 'Paylaşım linki' : 'Share link'}
              className="bz-input min-w-0 flex-1"
            />
            <button
              ref={copyBtnRef}
              id={SHARE_COPY_BUTTON_ID}
              type="button"
              className="bz-btn-primary min-h-11 min-w-[124px] shrink-0"
              onClick={() => void copy(defaultLink.id, defaultUrl, inputRef.current)}
            >
              {copiedId === defaultLink.id ? (
                <>
                  <Check size={14} aria-hidden="true" /> {isTr ? 'Kopyalandı' : 'Copied'}
                </>
              ) : (
                <>
                  <Copy size={14} aria-hidden="true" /> {isTr ? 'Kopyala' : 'Copy'}
                </>
              )}
            </button>
          </div>

          {manualHint && (
            <p className="text-[13px] font-medium text-[#92400E]">
              {isTr
                ? 'Link seçildi. Kopyalamak için Ctrl+C (Mac’te Cmd+C) tuşlarına basın.'
                : 'The link is selected. Press Ctrl+C (Cmd+C on Mac) to copy.'}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            {canNativeShare ? (
              <button
                type="button"
                className="bz-btn min-h-11 sm:min-h-9"
                onClick={() => void nativeShare(defaultUrl)}
              >
                <Share2 size={14} aria-hidden="true" /> {isTr ? 'Paylaş' : 'Share'}
              </button>
            ) : (
              <>
                <a
                  href={buildWhatsAppHref(title, defaultUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bz-btn min-h-11 sm:min-h-9"
                >
                  <MessageCircle size={14} aria-hidden="true" />
                  WhatsApp
                </a>
                <a href={buildMailtoHref(title, defaultUrl, locale)} className="bz-btn min-h-11 sm:min-h-9">
                  <Mail size={14} aria-hidden="true" />
                  {isTr ? 'E-posta' : 'E-mail'}
                </a>
              </>
            )}
          </div>

          <LinkQr url={defaultUrl} title={title} locale={locale} />
        </div>
      )}

      {/* Diğer linkler */}
      {others.length > 0 && (
        <div className="border-t border-pn-line pt-2">
          <Disclosure open={othersOpen} onToggle={() => setOthersOpen((v) => !v)} controls={othersId}>
            {isTr ? `Diğer linkler (${others.length})` : `Other links (${others.length})`}
          </Disclosure>
          {othersOpen && (
            <ul id={othersId} className="pn-list">
              {others.map((a) => {
                const used = isUsedUp({ status: a.status, recurrence: a.recurrence });
                const url = a.token ? buildShareUrl(appUrl, a.token) : '';
                return (
                  <li
                    key={a.id}
                    className="pn-list-row flex-wrap gap-y-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="flex min-w-0 items-center gap-2 text-[14px] font-medium text-pn-ink">
                        <span className="truncate">{shareLinkLabel(a, locale)}</span>
                        {used && (
                          <Badge kind="ghost" dot={false}>
                            {isTr ? 'Kullanıldı' : 'Used'}
                          </Badge>
                        )}
                      </p>
                      <p className="mt-0.5 text-[13px] text-[#737373]">
                        {isReusable(a.recurrence)
                          ? isTr ? 'Sürekli' : 'Reusable'
                          : isTr ? 'Tek seferlik' : 'One-time'}
                        {', '}
                        {responsesCount(a._count.responses, locale)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {!used && url && (
                        <button
                          type="button"
                          className="bz-btn-icon h-11 w-11 sm:h-9 sm:w-9"
                          onClick={() => void copy(a.id, url, null)}
                          aria-label={
                            copiedId === a.id
                              ? isTr ? 'Kopyalandı' : 'Copied'
                              : isTr ? `Linki kopyala: ${shareLinkLabel(a, locale)}` : `Copy link: ${shareLinkLabel(a, locale)}`
                          }
                        >
                          {copiedId === a.id ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                        </button>
                      )}
                      <button
                        type="button"
                        className="bz-btn bz-btn-sm min-h-11 text-[#B91C1C] sm:min-h-9"
                        onClick={() => askRevoke(a)}
                        disabled={busy !== null}
                      >
                        {isTr ? 'Linki kapat' : 'Close link'}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* Yeni link oluştur */}
      {(defaultLink || others.length > 0) && (
        <div className="border-t border-pn-line pt-2">
          <Disclosure open={newOpen} onToggle={() => setNewOpen((v) => !v)} controls={newId}>
            <Plus size={14} aria-hidden="true" /> {isTr ? 'Yeni link oluştur' : 'Create a new link'}
          </Disclosure>
          {newOpen && (
            <form id={newId} onSubmit={submitNew} className="mt-2 space-y-3">
              <Field
                label={isTr ? 'Link adı (isteğe bağlı)' : 'Link name (optional)'}
                hint={
                  isTr
                    ? "Sadece siz görürsünüz. Örn. 'Mutfak tableti' veya 'Ayşe, kasiyer adayı'."
                    : "Only you see this. E.g. 'Kitchen tablet' or 'Ayşe, cashier candidate'."
                }
              >
                <input
                  className="bz-input"
                  value={newName}
                  maxLength={200}
                  onChange={(e) => setNewName(e.target.value)}
                  autoComplete="off"
                  enterKeyHint="done"
                />
              </Field>
              <div className="space-y-1.5">
                <APSwitch
                  checked={newOnce}
                  onChange={setNewOnce}
                  label={isTr ? 'Tek seferlik olsun' : 'Make it one-time'}
                />
                <p className="text-[13px] leading-[1.5] text-[#737373]">
                  {isTr
                    ? 'Kapalıyken herkes istediği kadar doldurabilir (günlük kontrol listesi). Açıkken ilk yanıttan sonra link kapanır (örn. her aday için ayrı link).'
                    : 'Off: anyone can fill it as often as they like (daily checklist). On: the link closes after the first response (e.g. one link per candidate).'}
                </p>
                {kind === 'quiz' && (
                  <p className="text-[13px] leading-[1.5] text-[#737373]">
                    {isTr
                      ? "Test sonucu doldurana gösterilmez; yanıtları siz Sonuçlar'da görürsünüz."
                      : 'The test result is not shown to the person who fills it; you see the answers under Results.'}
                  </p>
                )}
              </div>
              <button type="submit" className="bz-btn-primary min-h-11 sm:min-h-0" disabled={busy !== null}>
                {busy === 'create' ? (isTr ? 'Oluşturuluyor' : 'Creating') : isTr ? 'Link oluştur' : 'Create link'}
              </button>
            </form>
          )}
        </div>
      )}

      {confirmEl}
    </section>
  );
}

/**
 * The same link as a code to hang on a wall: whoever works the shift scans it
 * and the list opens on their phone. Drawn and saved in the browser.
 */
function LinkQr({ url, title, locale }: { url: string; title: string; locale: UiLocale }) {
  const isTr = locale === 'tr';
  const [failed, setFailed] = useState(false);

  async function download() {
    setFailed(false);
    try {
      const mod = await import('qrcode');
      const lib = mod.default ?? mod;
      const href = await lib.toDataURL(url, {
        errorCorrectionLevel: 'M',
        margin: 2,
        width: 1200,
        color: { dark: '#111110', light: '#FFFFFF' },
      });
      const a = document.createElement('a');
      a.href = href;
      a.download = `qr-${safeQrFileName(title)}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="flex items-center gap-4 border-t border-pn-line pt-4">
      <span className="shrink-0 overflow-hidden rounded-[12px] border border-pn-line bg-white p-1">
        <QrGlyph url={url} className="w-[84px]" label={isTr ? `${title} QR kodu` : `QR code for ${title}`} />
      </span>
      <div className="min-w-0">
        <p className="text-[14px] font-medium text-pn-ink">{isTr ? 'Duvara asmak için QR' : 'A QR for the wall'}</p>
        <p className="mt-0.5 text-[13px] leading-snug text-[#737373]">
          {isTr
            ? 'Ekibiniz kodu okutunca liste telefonunda açılır.'
            : 'Your team scans it and the list opens on their phone.'}
        </p>
        <button type="button" className="bz-btn bz-btn-sm mt-2 min-h-11 sm:min-h-9" onClick={() => void download()}>
          <Download size={14} aria-hidden="true" /> {isTr ? "QR'ı indir" : 'Download QR'}
        </button>
        {failed && (
          <p role="alert" className="mt-2 text-[13px] text-[#B91C1C]">
            {isTr ? 'QR indirilemedi. Tekrar deneyin.' : 'The QR could not be saved. Try again.'}
          </p>
        )}
      </div>
    </div>
  );
}
