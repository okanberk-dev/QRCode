'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { MoreHorizontal, Sparkles } from 'lucide-react';
import { PulseMenu, PulseMenuItem } from '@/components/ui';
import { RatingBadge } from '@/components/dashboard/feedbacks/RatingBadge';
import { ReplyRiskNotice, useReplyRisk } from '@/components/reply/ReplyRiskNotice';
import { ReplyTemplatesMenu } from '@/components/reply/ReplyTemplatesMenu';
import { fillReplyTemplate, languageName, reviewerFirstName } from '@/lib/google-review-text';
import { formatStampInTimeZone, resolveDisplayTimeZone } from '@/lib/timezone';
import { autoReplyStatusLabel } from '@/lib/google-auto-reply-rules';
import type { InboxReview } from './inbox-client';

export interface SendResult {
  ok: boolean;
  message?: string;
}

interface Props {
  review: InboxReview;
  locale: 'tr' | 'en';
  businessName: string;
  canWrite: boolean;
  aiEnabled: boolean;
  focused: boolean;
  leaving: boolean;
  flagged: boolean;
  selectMode: boolean;
  selected: boolean;
  /** When this changes to a new value the composer opens (send-and-next, "R"). */
  openSignal: number;
  onToggleSelect: () => void;
  onToggleFlag: () => void;
  onFocus: () => void;
  onDraft: () => Promise<{ text: string | null; message?: string }>;
  onSend: (text: string, opts: { next: boolean }) => Promise<SendResult>;
  onDelete: () => Promise<SendResult>;
}

const DAY_MS = 24 * 3600_000;

function relative(iso: string | null, locale: 'tr' | 'en'): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const days = Math.floor((Date.now() - ms) / DAY_MS);
  if (days < 1) return locale === 'tr' ? 'bugün' : 'today';
  if (days < 30) return locale === 'tr' ? `${days} gün önce` : `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return locale === 'tr' ? `${months} ay önce` : `${months}mo ago`;
  const years = Math.floor(days / 365);
  return locale === 'tr' ? `${years} yıl önce` : `${years}y ago`;
}

export function InboxReviewCard({
  review,
  locale,
  businessName,
  canWrite,
  aiEnabled,
  focused,
  leaving,
  flagged,
  selectMode,
  selected,
  openSignal,
  onToggleSelect,
  onToggleFlag,
  onFocus,
  onDraft,
  onSend,
  onDelete,
}: Props) {
  const isTr = locale === 'tr';
  const rating = review.rating ?? 0;
  const low = rating > 0 && rating <= 3;
  const eligible = !review.hasReply && rating >= 4;
  const name = review.isAnonymous
    ? isTr ? 'İsimsiz müşteri' : 'Unnamed customer'
    : review.reviewerName || (isTr ? 'Google kullanıcısı' : 'Google user');

  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [sending, setSending] = useState<false | 'send' | 'next'>(false);
  const [drafting, setDrafting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<'send' | 'next' | 'delete' | null>(null);
  const [showTranslation, setShowTranslation] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const risk = useReplyRisk(text);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const consentRef = useRef<HTMLInputElement | null>(null);
  const cardRef = useRef<HTMLElement | null>(null);

  const openComposer = (prefill?: string) => {
    if (!canWrite) return;
    setText((prev) => prefill ?? (prev || review.draft?.body || ''));
    setError(null);
    setOpen(true);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  // Parent asks to open (send-and-next, "R" key).
  const lastSignal = useRef(openSignal);
  useEffect(() => {
    if (openSignal !== lastSignal.current) {
      lastSignal.current = openSignal;
      if (!review.hasReply) openComposer();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSignal]);

  useEffect(() => {
    if (focused && document.activeElement !== cardRef.current && !cardRef.current?.contains(document.activeElement)) {
      cardRef.current?.focus({ preventScroll: true });
      cardRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [focused]);

  const draft = async () => {
    setDrafting(true);
    setError(null);
    try {
      const res = await onDraft();
      if (res.text) openComposer(res.text);
      else if (res.message) setError(res.message);
    } finally {
      setDrafting(false);
    }
  };

  const send = async (next: boolean) => {
    if (sending) return;
    if (!text.trim()) {
      setLastAction(null);
      setError(isTr ? 'Önce yanıtınızı yazın.' : 'Write your reply first.');
      textareaRef.current?.focus();
      return;
    }
    if (risk.blocked) {
      textareaRef.current?.focus();
      return;
    }
    if (!confirmed) {
      setLastAction(null);
      setError(isTr ? 'Göndermek için onayı işaretleyin.' : 'Tick the confirmation to send.');
      consentRef.current?.focus();
      return;
    }
    setSending(next ? 'next' : 'send');
    setLastAction(next ? 'next' : 'send');
    setError(null);
    const res = await onSend(text.trim(), { next });
    setSending(false);
    if (res.ok) {
      // Close on success; the reply block below shows what was published.
      setOpen(false);
      setText('');
      setConfirmed(false);
    } else {
      setError(res.message ?? (isTr ? 'Yanıt gönderilemedi.' : 'The reply could not be sent.'));
    }
  };

  const remove = async () => {
    setDeleting(true);
    setLastAction('delete');
    setError(null);
    const res = await onDelete();
    setDeleting(false);
    setConfirmDelete(false);
    if (!res.ok) setError(res.message ?? (isTr ? 'Yanıt silinemedi.' : 'The reply could not be deleted.'));
  };

  const retry = () => {
    if (lastAction === 'delete') void remove();
    else void send(lastAction === 'next');
  };

  const tz = resolveDisplayTimeZone();
  const created = review.createTime ? formatStampInTimeZone(review.createTime, locale, tz) : '';
  const lang = review.language && review.language !== locale ? languageName(review.language, locale) : null;
  const autoLabel = review.hasReply ? null : autoReplyStatusLabel(review.autoReplyStatus, review.autoReplyCode, locale);

  // An answered review shows the answer itself; only who wrote it needs a word.
  const status: { text: string; cls: string } | null = review.hasReply
    ? review.autoReplyStatus === 'sent'
      ? { text: isTr ? 'Otomatik yanıtlandı' : 'Auto-replied', cls: 'text-pn-muted' }
      : null
    : flagged
      ? { text: isTr ? 'İşaretli' : 'Flagged', cls: 'text-pn-warn' }
      : review.draft?.body
        ? { text: isTr ? 'Taslağı hazır' : 'Draft ready', cls: 'text-pn-ink' }
        : null;
  const toolButton =
    'inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[14px] font-medium text-pn-ink transition-colors duration-150 hover:bg-pn-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pn-ink disabled:text-pn-muted';
  const errorLine = error && (
    <p role="alert" className="mt-2 flex flex-wrap items-center gap-x-3 text-[14px] text-pn-negative">
      {error}
      {lastAction && (
        <button type="button" onClick={retry} className="inline-flex min-h-11 items-center text-pn-ink underline underline-offset-4">
          {isTr ? 'Yeniden dene' : 'Try again'}
        </button>
      )}
    </p>
  );

  const when = (
    <span className="shrink-0 text-[13px] leading-[22px] text-pn-muted" title={created}>
      {relative(review.createTime, locale)}
    </span>
  );
  const canReplyHere = !review.hasReply && !open && canWrite && !selectMode;
  const flagLabel = flagged
    ? isTr ? 'İşareti kaldır' : 'Remove the flag'
    : isTr ? 'Sonra bakmak için işaretle' : 'Flag for later';

  return (
    <article
      ref={cardRef}
      tabIndex={-1}
      data-review-id={review.reviewId}
      onFocus={onFocus}
      aria-label={`${name}, ${rating}/5`}
      // The focused review (J / K) is tinted; everything else is plain.
      className={`flex gap-3 px-4 py-3.5 outline-none transition-[opacity,transform,background-color] duration-300 sm:px-6 sm:py-4 ${
        leaving ? 'pointer-events-none -translate-x-2 opacity-0' : ''
      } ${focused && !open ? 'lg:bg-pn-accent-soft' : ''}`}
    >
      {selectMode && (
        <label className="-ml-2 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center">
          <input
            type="checkbox"
            className="h-[18px] w-[18px] accent-pn-accent"
            checked={selected}
            disabled={!eligible}
            onChange={onToggleSelect}
            aria-label={isTr ? `${name} yorumunu seç` : `Select ${name}'s review`}
            title={
              eligible
                ? undefined
                : review.hasReply
                  ? isTr ? 'Bu yorum zaten yanıtlanmış' : 'Already replied'
                  : isTr ? '1–3 yıldızlı yorumlar tek tek yanıtlanır' : '1–3 star reviews are answered one by one'
            }
          />
        </label>
      )}

      {rating > 0 ? (
        <RatingBadge rating={rating} isTr={isTr} className="mt-0.5" />
      ) : (
        <span aria-hidden="true" className="h-10 w-10 shrink-0" />
      )}

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="min-w-0 truncate text-[15px] font-medium leading-[22px] text-pn-ink">{name}</span>
          {status && <span className={`shrink-0 text-[13px] ${status.cls}`}>{status.text}</span>}
          {!canReplyHere && <span className="ml-auto pl-1">{when}</span>}
        </div>

        <p
          className={`max-w-[75ch] whitespace-pre-wrap break-words text-[14px] leading-[1.55] sm:text-[15px] ${
            review.originalText ? 'text-pn-ink' : 'text-pn-muted'
          }`}
        >
          {review.originalText ?? (isTr ? 'Yalnız puan verdi' : 'Rating only')}
        </p>

        {lang && !review.translatedText && <p className="text-[13px] text-pn-muted">{lang}</p>}
        {review.translatedText && (
          <>
            <button
              type="button"
              onClick={() => setShowTranslation((v) => !v)}
              aria-expanded={showTranslation}
              className="min-h-11 text-[14px] text-pn-muted underline underline-offset-4 hover:text-pn-ink"
            >
              {showTranslation
                ? isTr ? 'Çeviriyi gizle' : 'Hide translation'
                : isTr
                  ? `Çeviriyi göster${lang ? ` (${lang})` : ''}`
                  : `Show translation${lang ? ` (${lang})` : ''}`}
            </button>
            {showTranslation && (
              <p className="mb-1 max-w-[75ch] whitespace-pre-wrap break-words text-[14px] leading-[1.55] text-pn-muted">
                {review.translatedText}
              </p>
            )}
          </>
        )}

        {review.hasReply && !open && (
          <div className="mt-2 flex items-start gap-2">
            <div className="min-w-0 max-w-[75ch] flex-1 border-l-2 border-pn-line-strong pl-3">
              <p className="whitespace-pre-wrap break-words text-[14px] leading-[1.55] text-pn-muted">
                {review.replyComment}
              </p>
              <p className="mt-0.5 text-[13px] text-pn-muted">
                {isTr ? 'Yanıtınız' : 'Your reply'}
                {review.replyUpdateTime && `, ${formatStampInTimeZone(review.replyUpdateTime, locale, tz)}`}
              </p>
            </div>
            {canWrite && !confirmDelete && (
              <PulseMenu
                trigger={
                  <button
                    type="button"
                    className="pn-quiet-btn -my-1 -mr-2 ml-auto"
                    aria-label={isTr ? `${name}: yanıt işlemleri` : `${name}: reply options`}
                  >
                    <MoreHorizontal size={18} aria-hidden="true" />
                  </button>
                }
              >
                <PulseMenuItem onSelect={() => window.setTimeout(() => openComposer(review.replyComment ?? ''), 60)}>
                  {isTr ? 'Yanıtı düzenle' : 'Edit the reply'}
                </PulseMenuItem>
                <PulseMenuItem danger onSelect={() => setConfirmDelete(true)}>
                  {isTr ? 'Yanıtı sil' : 'Delete the reply'}
                </PulseMenuItem>
              </PulseMenu>
            )}
          </div>
        )}
        {confirmDelete && (
          <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label={isTr ? 'Yanıtı sil' : 'Delete the reply'}>
            <span className="text-[14px] text-pn-ink">
              {isTr ? "Yanıtınız Google'dan silinsin mi?" : 'Delete your reply from Google?'}
            </span>
            <button
              type="button"
              onClick={() => void remove()}
              disabled={deleting}
              aria-busy={deleting || undefined}
              className="bz-btn !text-pn-negative"
            >
              {isTr ? 'Yanıtı sil' : 'Delete reply'}
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="bz-btn">
              {isTr ? 'Vazgeç' : 'Cancel'}
            </button>
          </div>
        )}

        {autoLabel && <p className="mt-1 text-[13px] text-pn-muted">{autoLabel}</p>}

        {open && (
          <div className="mt-2 max-w-[720px]">
            <div className="flex min-h-11 items-center justify-between gap-2">
              <label htmlFor={`gr-${review.reviewId}`} className="text-[15px] font-medium text-pn-ink">
                {isTr ? 'Yanıtınız' : 'Your reply'}
              </label>
              <span className="-mr-3 flex items-center">
                {aiEnabled && (
                  <button
                    type="button"
                    onClick={() => void draft()}
                    disabled={drafting}
                    aria-busy={drafting || undefined}
                    className={toolButton}
                  >
                    <Sparkles size={15} aria-hidden="true" />
                    {drafting ? (isTr ? 'Yazılıyor' : 'Writing') : isTr ? 'AI taslağı' : 'AI draft'}
                  </button>
                )}
                <ReplyTemplatesMenu
                  locale={locale}
                  draft={text}
                  triggerClassName="bg-transparent !text-[14px] min-h-11 px-3 hover:bg-pn-canvas"
                  onInsert={(tpl) =>
                    openComposer(
                      fillReplyTemplate(tpl, { firstName: reviewerFirstName(review.reviewerName), businessName }),
                    )
                  }
                />
              </span>
            </div>
            <textarea
              ref={textareaRef}
              id={`gr-${review.reviewId}`}
              rows={4}
              className="bz-input mt-1 w-full resize-y text-[16px] leading-[1.55] sm:text-[15px]"
              value={text}
              onChange={(e) => {
                setText(e.target.value.slice(0, 4096));
                if (error && !lastAction) setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  void send(e.shiftKey);
                }
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setOpen(false);
                  cardRef.current?.focus();
                }
              }}
              placeholder={
                low
                  ? isTr
                    ? 'Örnek: Özür dileriz. Bunu şöyle düzelttik…'
                    : 'Example: We are sorry. This is what we changed…'
                  : isTr
                    ? 'Örnek: Teşekkür ederiz, yine bekleriz.'
                    : 'Example: Thank you, see you again.'
              }
              aria-describedby={`gr-hint-${review.reviewId}`}
              aria-invalid={risk.blocked || undefined}
              enterKeyHint="enter"
            />
            <p id={`gr-hint-${review.reviewId}`} className="mt-1 text-[13px] text-pn-muted">
              {isTr ? "Google'da herkes görür." : 'Everybody on Google can read it.'}
            </p>
            <ReplyRiskNotice risk={risk} locale={locale} className="mt-2" />
            <label className="mt-1 flex min-h-11 cursor-pointer items-start gap-2.5 py-2.5 text-[13px] leading-[1.5] text-pn-muted">
              <input
                ref={consentRef}
                type="checkbox"
                checked={confirmed}
                onChange={(e) => {
                  setConfirmed(e.target.checked);
                  if (e.target.checked && !lastAction) setError(null);
                }}
                className="mt-px h-[18px] w-[18px] shrink-0 accent-pn-accent"
              />
              <span>
                {isTr
                  ? 'Bu yanıtın içeriğinden bizzat sorumlu olduğumu, tehdit, hakaret, iftira veya yasa dışı bir ifade içermediğini onaylıyorum ('
                  : 'I confirm I am solely responsible for this reply and that it contains no threat, insult, defamation or unlawful statement ('}
                <Link
                  href={`/${locale}/kabul-edilebilir-kullanim`}
                  target="_blank"
                  rel="noopener"
                  className="text-pn-ink underline underline-offset-2"
                >
                  {isTr ? 'Kabul Edilebilir Kullanım Politikası' : 'Acceptable Use Policy'}
                </Link>
                ).
              </span>
            </label>
            {errorLine}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void send(false)}
                disabled={Boolean(sending)}
                aria-busy={sending === 'send' || undefined}
                className="bz-btn-primary max-sm:w-full"
                title="Ctrl / ⌘ + Enter"
              >
                {isTr ? 'Yanıtı gönder' : 'Send reply'}
              </button>
              <button
                type="button"
                onClick={() => void send(true)}
                disabled={Boolean(sending)}
                aria-busy={sending === 'next' || undefined}
                className="bz-btn max-sm:flex-1"
                title="Ctrl / ⌘ + Shift + Enter"
              >
                {isTr ? 'Gönder, sonrakine geç' : 'Send, go to next'}
              </button>
              <button type="button" onClick={() => setOpen(false)} className="bz-btn">
                {isTr ? 'Vazgeç' : 'Cancel'}
              </button>
            </div>
            {/* Wide screens have it in the row's menu. */}
            <button
              type="button"
              onClick={onToggleFlag}
              className="mt-1 min-h-11 text-[14px] text-pn-ink underline underline-offset-4 sm:hidden"
            >
              {flagLabel}
            </button>
          </div>
        )}

        {!open && errorLine}
      </div>

      {/* Beside the text, not under it: one review stays two lines high. */}
      {canReplyHere && (
        <div className="flex shrink-0 flex-col items-end">
          {when}
          <div className="-mb-2 flex items-center gap-1 sm:-mr-3 sm:mb-0 sm:mt-1">
            {drafting && (
              <span role="status" className="mr-1 text-[13px] text-pn-muted">
                {isTr ? 'Taslak yazılıyor' : 'Writing a draft'}
              </span>
            )}
            <button
              type="button"
              onClick={() => openComposer()}
              aria-label={isTr ? `${name}: yanıtla` : `Reply to ${name}`}
              className="bz-btn max-sm:!min-w-0 max-sm:!bg-transparent max-sm:!px-0 max-sm:underline max-sm:underline-offset-4"
            >
              {isTr ? 'Yanıtla' : 'Reply'}
            </button>
            <span className="hidden sm:block">
              <PulseMenu
                trigger={
                  <button
                    type="button"
                    className="pn-quiet-btn"
                    aria-label={isTr ? `${name}: diğer işlemler` : `${name}: more options`}
                  >
                    <MoreHorizontal size={18} aria-hidden="true" />
                  </button>
                }
              >
                {aiEnabled && (
                  <PulseMenuItem disabled={drafting} onSelect={() => void draft()}>
                    {isTr ? 'AI taslağı yazdır' : 'Write an AI draft'}
                  </PulseMenuItem>
                )}
                <PulseMenuItem onSelect={onToggleFlag}>{flagLabel}</PulseMenuItem>
              </PulseMenu>
            </span>
          </div>
        </div>
      )}
    </article>
  );
}
