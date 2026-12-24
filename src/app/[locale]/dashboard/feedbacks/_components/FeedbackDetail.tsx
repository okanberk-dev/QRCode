'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { hasReplyChannel, redirectBadgeLabel } from '@/lib/feedback-metrics';
import { ArrowLeft, Bookmark, Flag } from 'lucide-react';
import { HeaderMore, type HeaderMoreItem } from '@/components/ui/HeaderMore';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import type { Locale } from '@/lib/translations';
import { feedbackOriginText } from '@/components/dashboard/feedbacks/FeedbackOrigin';
import { RatingBadge } from '@/components/dashboard/feedbacks/RatingBadge';
import { feedbackStatuses } from './feedback-status';
import type { AiSource, AiTone, FeedbackRow, ReplyTone, SentReply } from './types';
import {
  formatDateTime,
  formatStamp,
  platformLabel,
  timeAgoLabel,
} from './utils';
import { PulseAiSuggestion, ReplyComposer, focusReplyTextarea } from './FeedbackReplyComposer';
import { AiSummaryCard } from './AiSummaryCard';
import PlanLockedNotice from '@/components/dashboard/plan/PlanLockedNotice';

interface FeedbackDetailProps {
  feedback: FeedbackRow;
  locale: Locale;

  /** Mobile push-route geri butonu (yalnız mobil görünümde göster). */
  showBackButton: boolean;
  /**
   * Show the business name in the header. Off when the inbox is scoped to a
   * single business — the business switcher already names it.
   */
  showBusiness?: boolean;
  onBack: () => void;

  /** Flag toggle */
  onFlag: () => void;
  /** Stage 13 (§38.83) — Beklemede toggle (optimistic + revert in the page). */
  onTogglePending: () => void;

  /** Sent replies thread */
  sentReplies: SentReply[];
  sentLoading: boolean;

  /** AI block + reply composer */
  aiLoading: boolean;
  aiRegenerating: boolean;
  aiSuggestion: string;
  aiSource: AiSource;
  aiFromBackground: boolean;
  aiTone: AiTone;
  setAiTone: (v: AiTone) => void;
  /** Admin master flag `pulseAiEnabled=false` (API 403 `pulse_ai_disabled_by_admin`). */
  aiDisabledByAdmin?: boolean;
  onRegenerateAi: (tone?: AiTone) => void;
  /** Composer header "AI taslağı": existing draft → reply box, else write one. */
  onAiDraftToReply?: () => void;
  onUseAiAndSend: () => void;
  onCopyAiToDraft: () => void;

  replyDraft: string;
  setReplyDraft: (v: string) => void;
  sendEmail: boolean;
  setSendEmail: (v: boolean) => void;
  confirmResponsibility: boolean;
  setConfirmResponsibility: (v: boolean) => void;
  sendingReply: boolean;
  onSendReply: () => void;
  replyNotice: { msg: string; tone: ReplyTone } | null;
}

/** Detail-pane placeholder while the list loads (rating box, title, comment). */
export function FeedbackDetailSkeleton() {
  return (
    <div className="px-4 py-5 sm:px-6 sm:py-6 lg:px-7" aria-hidden="true">
      <div className="flex items-start gap-4">
        <SkBox className="h-12 w-12 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-2 pt-1">
          <SkBox className="h-6 w-48 max-w-full" />
          <SkBox className="h-4 w-64 max-w-full" />
        </div>
      </div>
      <SkBox className="mt-6 h-4 w-full max-w-[520px]" />
      <SkBox className="mt-2.5 h-4 w-3/4 max-w-[400px]" />
    </div>
  );
}

export function FeedbackDetail(props: FeedbackDetailProps) {
  const {
    feedback: active,
    locale,
    showBackButton,
    showBusiness = true,
    onBack,
    onFlag,
    onTogglePending,
    sentReplies,
    sentLoading,
  } = props;
  const isTr = locale === 'tr';
  // Another review → both scroll areas start at the top. Without this the
  // new review opened wherever the last one had been scrolled to.
  const bodyRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    if (dockRef.current) dockRef.current.scrollTop = 0;
  }, [active.id]);
  // "Olduğu gibi gönder" before the confirmation is ticked: the draft goes into
  // the reply box and the box asks for the tick.
  const [consentAsked, setConsentAsked] = useState(0);
  const titleId = `feedback-detail-title-${active.id}`;
  const isPending = active.isPending === true;
  const isFlagged = active.isFlagged === true;

  // A failed e-mail still creates a reply row (isReplied = true). Keep the
  // composer available so "Yeniden dene" can refill and resend.
  const lastReplyFailed =
    sentReplies.length > 0 && sentReplies[sentReplies.length - 1]?.status === 'failed';
  const isHigh = active.rating >= 4;
  // Replies go out by e-mail only (§58): without a customer e-mail there is
  // no composer, no AI draft and no "needs reply" — a short note instead.
  const hasEmail = hasReplyChannel(active.customerEmail);
  const canReply = !isHigh && hasEmail && (!active.isReplied || lastReplyFailed);
  const showAiCard = !isHigh && hasEmail && !active.isReplied;
  // Pulse AI off for the business (GET /api/feedback sends it per row as
  // `aiAutoDraftEnabled`; a 403 from suggest-reply sets aiDisabledByAdmin).
  // No AI buttons then, one plan notice instead of a click into a 403.
  const aiOff = active.aiAutoDraftEnabled === false || props.aiDisabledByAdmin === true;
  const noReplyChannel = !isHigh && !hasEmail && !active.isReplied;

  const aspects = [
    { key: 'food', label: isTr ? 'Yemek' : 'Food', value: active.foodRating },
    { key: 'service', label: isTr ? 'Servis' : 'Service', value: active.serviceRating },
    { key: 'atmosphere', label: isTr ? 'Atmosfer' : 'Atmosphere', value: active.atmosphereRating },
  ].filter((a): a is { key: string; label: string; value: number } => typeof a.value === 'number');

  const jobs: HeaderMoreItem[] = [
    {
      id: 'pending',
      icon: Bookmark,
      label: isTr ? (isPending ? 'Beklemeden çıkar' : 'Beklemeye al') : isPending ? 'Take off hold' : 'Put on hold',
      onSelect: onTogglePending,
    },
    {
      id: 'flag',
      icon: Flag,
      label: isTr ? (isFlagged ? 'İşareti kaldır' : 'İşaretle') : isFlagged ? 'Remove the flag' : 'Flag',
      onSelect: onFlag,
    },
  ];
  const statuses = feedbackStatuses(active, isTr);
  const place = [showBusiness ? active.restaurant?.name : null, feedbackOriginText(active.tableNumber, isTr)]
    .filter(Boolean)
    .join(', ');

  // Why there is no reply box, in one short paragraph.
  let note: ReactNode = null;
  if (isHigh && !active.redirected) {
    note = active.platform
      ? isTr
        ? `Yanıt gerekmiyor. Müşteriye ${platformLabel(active.platform, isTr)} yorum sayfası açıldı.`
        : `No reply needed. The customer was shown the ${platformLabel(active.platform, isTr)} review page.`
      : isTr
        ? 'Yanıt gerekmiyor.'
        : 'No reply needed.';
  } else if (noReplyChannel) {
    note = (
      <>
        {isTr
          ? 'Müşteri e-posta bırakmadığı için buradan yanıt gönderilemez.'
          : 'The customer left no e-mail, so a reply cannot be sent from here.'}
        {active.customerPhone && (
          <>
            {' '}
            {isTr ? 'Telefonu:' : 'Phone:'}{' '}
            <a
              href={`tel:${active.customerPhone.replace(/[^\d+]/g, '')}`}
              className="text-pn-ink underline underline-offset-4"
            >
              {active.customerPhone}
            </a>
          </>
        )}
      </>
    );
  }

  return (
    <section
      // Buttons are grey here: white ones would vanish on the white pane.
      className="flex flex-col bg-white sm:rounded-[28px] sm:[&_.bz-btn]:bg-[#F6F6F6] sm:[&_.bz-btn:hover]:bg-[#EBEBEB] lg:min-h-0 lg:flex-1"
      role="region"
      aria-labelledby={titleId}
    >
      {/* Phones and tablets: the way back, under the 72px shell bar. The
          phone's own back gesture does the same (history entry per review). */}
      {showBackButton && (
        <div className="sticky top-[72px] z-10 flex items-center justify-between gap-2 bg-white px-4 py-2 sm:rounded-t-[28px] sm:px-6 lg:hidden">
          <button
            type="button"
            onClick={onBack}
            className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-full px-2 text-[15px] font-medium text-pn-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pn-ink"
            aria-label={isTr ? 'Yorumlar listesine dön' : 'Back to reviews'}
          >
            <ArrowLeft size={18} aria-hidden="true" />
            {isTr ? 'Yorumlar' : 'Reviews'}
          </button>
          <div className="flex items-center gap-2">
            <HeaderMore items={jobs} />
          </div>
        </div>
      )}

      <div ref={bodyRef} className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        <div className="px-4 pb-6 pt-3 sm:px-6 lg:px-7 lg:pb-8 lg:pt-6">
          {/* The name keeps at least 260px; in a narrow pane the actions wrap
              onto their own line instead of squeezing it. */}
          <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
            <div className="flex min-w-0 flex-[1_1_260px] items-start gap-4">
              <RatingBadge rating={active.rating} isTr={isTr} size="lg" />
              <div className="min-w-0 flex-1">
                <h2 id={titleId} tabIndex={-1} className="pn-card-title break-words text-pn-ink outline-none">
                  {active.customerName || (isTr ? 'İsimsiz müşteri' : 'Unnamed customer')}
                </h2>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[14px] text-pn-muted">
                  {/* §46 — exact stamp in the business time zone. */}
                  <time dateTime={active.createdAt} title={timeAgoLabel(active.createdAt, locale)}>
                    {formatDateTime(active.createdAt, locale)}
                  </time>
                  {place && <span className="min-w-0 break-words">{place}</span>}
                  {statuses.map((status) => (
                    <span key={status.key} className={status.className}>
                      {status.label}
                    </span>
                  ))}
                </p>
              </div>
            </div>
            <div className="hidden shrink-0 flex-wrap justify-end gap-2 lg:flex">
              <HeaderMore items={jobs} />
            </div>
          </div>

          {/* What the customer wrote: the largest text of the pane. */}
          {active.comment ? (
            <blockquote className="mt-5 max-w-[68ch] whitespace-pre-line break-words text-[17px] leading-[1.6] text-pn-ink">
              {active.comment}
            </blockquote>
          ) : active.redirected ? (
            <p className="mt-5 max-w-[68ch] text-[15px] leading-[1.6] text-pn-muted">
              <span className="text-pn-ink">{redirectBadgeLabel(active.platform, isTr)}.</span>{' '}
              {isTr
                ? 'Müşteri puan verdi ve platformun yorum sayfası açıldı. Yazdıysa yorumu o platformda görünür.'
                : 'The customer rated and the platform review page opened. Any review they wrote appears there.'}
            </p>
          ) : (
            <p className="mt-5 text-[15px] text-pn-muted">
              {isTr ? 'Müşteri yalnız puan verdi, bir şey yazmadı.' : 'The customer left a rating without text.'}
            </p>
          )}

          {/* Aspect ratings the customer gave on the public form. */}
          {aspects.length > 0 && (
            <ul
              className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-pn-muted"
              aria-label={isTr ? 'Detaylı puanlar' : 'Detailed ratings'}
            >
              {aspects.map((a) => (
                <li key={a.key}>
                  {a.label} <span className="text-pn-ink">{a.value}/5</span>
                </li>
              ))}
            </ul>
          )}

          {/* AI summary, only on request. */}
          {active.comment && active.comment.trim().length >= 10 && !aiOff && (
            <AiSummaryCard key={active.id} feedbackId={active.id} isTr={isTr} locale={isTr ? 'tr' : 'en'} />
          )}

          {sentReplies.length > 0 && (
            <section className="mt-6 border-t border-pn-line pt-5">
              <h3 className="text-[15px] font-medium text-pn-ink">
                {isTr
                  ? sentReplies.length > 1
                    ? 'Gönderilen yanıtlar'
                    : 'Yanıtınız'
                  : sentReplies.length > 1
                    ? 'Sent replies'
                    : 'Your reply'}
              </h3>
              <ol className="pn-list mt-1">
                {sentReplies.map((rep) => {
                  const failed = rep.status === 'failed';
                  return (
                    <li key={rep.id} className="py-3">
                      <p className="max-w-[68ch] whitespace-pre-line break-words text-[15px] leading-[1.6] text-pn-ink">
                        {rep.body}
                      </p>
                      <p className="mt-1 flex flex-wrap gap-x-3 text-[13px] text-pn-muted">
                        <span>
                          {rep.channel === 'email'
                            ? isTr
                              ? 'E-postayla'
                              : 'By e-mail'
                            : isTr
                              ? 'Yalnız panelde kayıtlı'
                              : 'Kept in the panel only'}
                        </span>
                        <time dateTime={rep.createdAt} title={formatDateTime(rep.createdAt, locale)}>
                          {formatStamp(rep.createdAt, locale)}
                        </time>
                        {failed && (
                          <span className="text-pn-negative">{isTr ? 'Gönderilemedi' : 'Could not be sent'}</span>
                        )}
                      </p>
                      {failed && (
                        <button
                          type="button"
                          onClick={() => {
                            props.setReplyDraft(rep.body);
                            focusReplyTextarea();
                          }}
                          className="bz-btn mt-3"
                        >
                          {isTr ? 'Düzenleyip yeniden gönder' : 'Edit and send again'}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ol>
              {/* The reply box leaves the page after a successful send; its
                  confirmation stays here. */}
              {!canReply && props.replyNotice && (
                <p
                  role="status"
                  className={`text-[14px] ${props.replyNotice.tone === 'error' ? 'text-pn-negative' : 'text-pn-positive'}`}
                >
                  {props.replyNotice.msg}
                </p>
              )}
            </section>
          )}

          {/* Only reviews that have a reply can have a thread to load (a
              failed send also sets isReplied), so no loader flash otherwise. */}
          {sentLoading && sentReplies.length === 0 && active.isReplied && (
            <p className="mt-6 text-[14px] text-pn-muted" role="status">
              {isTr ? 'Yanıt yükleniyor' : 'Loading the reply'}
            </p>
          )}

          {/* Pulse AI draft (low rating, not replied) or the module notice. */}
          {showAiCard && aiOff ? (
            <PlanLockedNotice
              module="pulseAi"
              locale={isTr ? 'tr' : 'en'}
              variant="inline"
              businessName={active.restaurant?.name}
              className="mt-6"
            />
          ) : showAiCard ? (
            // Shown once there is something to show: a saved or new draft or a
            // draft being written. With no draft the reply box's "AI taslağı"
            // is the way in.
            (props.aiSuggestion || props.aiLoading || props.aiRegenerating) && (
              <PulseAiSuggestion
                locale={locale}
                aiLoading={props.aiLoading}
                aiRegenerating={props.aiRegenerating}
                aiSuggestion={props.aiSuggestion}
                aiSource={props.aiSource}
                aiFromBackground={props.aiFromBackground}
                aiTone={props.aiTone}
                setAiTone={props.setAiTone}
                onRegenerateAi={props.onRegenerateAi}
                onUseAiAndSend={() => {
                  if (props.confirmResponsibility) {
                    props.onUseAiAndSend();
                    return;
                  }
                  props.onCopyAiToDraft();
                  setConsentAsked((n) => n + 1);
                }}
                onCopyAiToDraft={props.onCopyAiToDraft}
                sendingReply={props.sendingReply}
              />
            )
          ) : note ? (
            <p role="note" className="mt-6 max-w-[68ch] text-[14px] leading-[1.6] text-pn-muted">
              {note}
            </p>
          ) : null}
        </div>
      </div>

      {/* Reply box — docked on lg, OUTSIDE the scroll area so it can never
          cover the body. Inline at the end of the body on phones.
          lg sizing: a column flex box capped at 48% of the pane, with a
          floor so the whole box (label → Send) fits even on 720–768px tall
          screens, and a little more room while the owner is typing. Only the
          textarea shrinks (ReplyComposer), so a long draft scrolls inside the
          textarea and Send never drops out of view; the dock itself only
          scrolls as a last resort. */}
      {canReply && (
        <div
          ref={dockRef}
          className="border-t border-pn-line bg-white px-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-3 max-lg:mx-4 max-lg:px-0 sm:rounded-b-[28px] sm:max-lg:mx-6 lg:flex lg:max-h-[max(48%,250px)] lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:px-7 lg:pb-5 lg:focus-within:max-h-[max(52%,290px)]"
        >
          <ReplyComposer
            feedback={active}
            locale={locale}
            replyDraft={props.replyDraft}
            setReplyDraft={props.setReplyDraft}
            sendEmail={props.sendEmail}
            setSendEmail={props.setSendEmail}
            confirmResponsibility={props.confirmResponsibility}
            setConfirmResponsibility={props.setConfirmResponsibility}
            consentAsked={consentAsked}
            sendingReply={props.sendingReply}
            onSendReply={props.onSendReply}
            replyNotice={props.replyNotice}
            onAiDraft={showAiCard && !aiOff ? props.onAiDraftToReply : undefined}
            aiBusy={props.aiLoading || props.aiRegenerating}
            hasAiDraft={Boolean(props.aiSuggestion)}
          />
        </div>
      )}
    </section>
  );
}

export default FeedbackDetail;
