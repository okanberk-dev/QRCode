'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowDownToLine, Loader2, Mail, RotateCw, Send, Sparkles } from 'lucide-react';
import type { Locale } from '@/lib/translations';
import { ReplyRiskNotice, useReplyRisk } from '@/components/reply/ReplyRiskNotice';
import { ReplyTemplatesMenu } from '@/components/reply/ReplyTemplatesMenu';
import type { AiSource, AiTone, FeedbackRow, ReplyTone } from './types';

/** API limit for a reply body (`/api/feedback/[id]/reply` → 413 body_too_long). */
export const REPLY_MAX_LENGTH = 2000;

export const REPLY_TEXTAREA_ID = 'reply-textarea-input';

/** Focus the reply textarea and put the caret at the end. */
export function focusReplyTextarea() {
  if (typeof window === 'undefined') return;
  window.requestAnimationFrame(() => {
    const textarea = document.getElementById(REPLY_TEXTAREA_ID) as HTMLTextAreaElement | null;
    if (!textarea) return;
    textarea.focus();
    textarea.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    const len = textarea.value.length;
    textarea.setSelectionRange(len, len);
  });
}

/* ============================================================================
 * Pulse AI suggestion card — lives in the scrollable detail body, right above
 * the docked reply composer.
 * ========================================================================== */

interface PulseAiSuggestionCardProps {
  locale: Locale;
  aiLoading: boolean;
  aiRegenerating: boolean;
  aiSuggestion: string;
  aiSource: AiSource;
  aiFromBackground: boolean;
  aiTone: AiTone;
  setAiTone: (v: AiTone) => void;
  /** Yönetici Pulse AI'yı bu işletme için kapattı — AI aksiyonları gizlenir. */
  aiDisabledByAdmin?: boolean;
  /** Pass the tone when it was just changed — the page's state is not updated yet. */
  onRegenerateAi: (tone?: AiTone) => void;
  onUseAiAndSend: () => void;
  onCopyAiToDraft: () => void;
  /** §45 — the one-click send needs the same per-message consent as Send. */
  confirmResponsibility: boolean;
  sendingReply: boolean;
}

export function PulseAiSuggestionCard({
  locale,
  aiLoading,
  aiRegenerating,
  aiSuggestion,
  aiSource,
  aiFromBackground,
  aiTone,
  setAiTone,
  aiDisabledByAdmin = false,
  onRegenerateAi,
  onUseAiAndSend,
  onCopyAiToDraft,
  confirmResponsibility,
  sendingReply,
}: PulseAiSuggestionCardProps) {
  const isTr = locale === 'tr';
  const hasSuggestion = !aiLoading && Boolean(aiSuggestion);
  const isTemplate = aiSource === 'template' || aiSource === 'template-fallback';
  // §48 — an AI draft goes through the same gate as a typed reply.
  const suggestionRisk = useReplyRisk(hasSuggestion ? aiSuggestion : '');

  const toneSelect = (
    <select
      value={aiTone}
      onChange={(e) => {
        const next = e.target.value as AiTone;
        setAiTone(next);
        // Tone change auto-regenerates an existing draft (no extra click).
        if (aiSuggestion && !aiRegenerating && !aiLoading) {
          onRegenerateAi(next);
        }
      }}
      disabled={aiLoading || aiRegenerating}
      aria-label={isTr ? 'Pulse AI yanıt tonu' : 'Pulse AI reply tone'}
      title={
        isTr ? 'Tonu değiştirince taslak otomatik yenilenir' : 'Changing tone auto-regenerates the draft'
      }
      /* Native select as a white pill on the light green AI panel. 16px + 44px
         on mobile (iOS zoom, touch target), 40px from sm. */
      className="min-h-[44px] w-full cursor-pointer rounded-full border-0 bg-white px-4 py-2 text-[16px] font-medium text-pn-ink outline-none transition-colors duration-200 hover:bg-[#F6F6F6] focus-visible:ring-2 focus-visible:ring-pn-accent disabled:opacity-50 sm:min-h-10 sm:w-auto sm:py-0 sm:text-[13px]"
    >
      <option value="warm" className="text-pn-ink">
        {isTr ? 'Ton: Samimi' : 'Tone: Warm'}
      </option>
      <option value="formal" className="text-pn-ink">
        {isTr ? 'Ton: Resmi' : 'Tone: Formal'}
      </option>
      <option value="apologetic" className="text-pn-ink">
        {isTr ? 'Ton: Özür' : 'Tone: Apologetic'}
      </option>
    </select>
  );

  return (
    // Fintora calm AI panel: light green surface, a small black sparkle circle,
    // ink text — no dark fill, no gradient, no glow.
    <div className="mt-5 rounded-[20px] bg-pn-accent-soft p-4 text-pn-ink sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span
          aria-hidden="true"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-pn-accent text-white"
        >
          <Sparkles size={15} strokeWidth={2} />
        </span>
        <span className="text-[14px] font-medium text-pn-ink">
          {isTr ? 'Pulse AI önerisi' : 'Pulse AI suggestion'}
        </span>
        {aiLoading ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-[12px] font-medium text-[#737373]">
            <Loader2 size={11} className="animate-spin" aria-hidden="true" />
            {isTr ? 'Hazırlanıyor' : 'Working'}
          </span>
        ) : (
          <>
            {aiSource === 'openai' && (
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[12px] font-medium text-pn-accent">
                AI
              </span>
            )}
            {isTemplate && (
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[12px] font-medium text-[#737373]">
                {isTr ? 'Şablon' : 'Template'}
              </span>
            )}
            {aiFromBackground && (
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[12px] font-medium text-[#23863A]">
                {isTr ? 'Hazır' : 'Ready'}
              </span>
            )}
          </>
        )}
      </div>

      {aiDisabledByAdmin ? (
        // Fallback only: FeedbackDetail shows the plan notice instead of this
        // card when Pulse AI is off (pulse_ai_disabled_by_admin 403).
        <p className="mt-3 text-[14px] leading-[1.6] text-[#737373]">
          {isTr
            ? 'Pulse AI bu işletmenin paketinde kapalı. Paketleri Hesabım › Plan ve faturalama bölümünde görebilirsiniz.'
            : "Pulse AI is off in this business's plan. See the plans under Account › Plan & billing."}
        </p>
      ) : aiLoading ? (
        <div className="mt-3 space-y-2" aria-hidden="true">
          <div className="h-3 w-full animate-pulse rounded-full bg-white" />
          <div className="h-3 w-[88%] animate-pulse rounded-full bg-white" />
          <div className="h-3 w-[60%] animate-pulse rounded-full bg-white" />
        </div>
      ) : (
        <p className="mt-3 whitespace-pre-line break-words text-[14px] leading-[1.65] text-[#262626]">
          {aiSuggestion
            ? aiSuggestion
            : isTr
              ? 'Bu yorum için henüz taslak yok. "Taslak oluştur" dediğinizde Pulse AI bir yanıt önerir; siz göndermeden hiçbir şey gitmez.'
              : 'No draft for this review yet. "Generate draft" asks Pulse AI for a reply; nothing is sent until you send it.'}
        </p>
      )}

      {!aiDisabledByAdmin && !aiLoading && isTemplate && aiSuggestion && (
        <p className="mt-3 inline-flex items-start gap-2 text-[13px] leading-[1.5] text-[#8A5A00]">
          <span aria-hidden="true" className="mt-0.5">
            ⚠
          </span>
          <span>
            {isTr
              ? 'AI servisi şu an pasif; bu bir hazır şablon taslaktır. "Yeniden öner" ile tekrar deneyebilirsiniz.'
              : 'AI service is currently unavailable; this is a generic template. Click "Regenerate" to retry.'}
          </span>
        </p>
      )}

      {!aiDisabledByAdmin && (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          {hasSuggestion ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onCopyAiToDraft();
                  focusReplyTextarea();
                }}
                className="bz-btn-primary w-full sm:min-h-10 sm:w-auto sm:px-5 sm:text-[13px]"
              >
                <ArrowDownToLine size={15} strokeWidth={2} aria-hidden="true" />
                {isTr ? 'Yanıta aktar' : 'Copy to reply'}
              </button>
              <button
                type="button"
                onClick={onUseAiAndSend}
                disabled={sendingReply || !confirmResponsibility || suggestionRisk.blocked}
                className="bz-btn w-full bg-white hover:bg-[#F6F6F6] disabled:bg-white/60 sm:min-h-10 sm:w-auto sm:px-4 sm:text-[13px]"
                title={
                  !confirmResponsibility
                    ? isTr
                      ? 'Göndermeden önce sorumluluk onayını işaretleyin'
                      : 'Confirm the responsibility checkbox before sending'
                    : isTr
                      ? 'AI taslağını doğrudan gönder'
                      : 'Send the AI draft directly'
                }
              >
                {sendingReply ? (
                  <Loader2 size={14} strokeWidth={2} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Send size={14} strokeWidth={2} aria-hidden="true" />
                )}
                {isTr ? 'Olduğu gibi gönder' : 'Send as is'}
              </button>
              <button
                type="button"
                onClick={() => onRegenerateAi()}
                disabled={aiRegenerating}
                className="bz-btn w-full bg-white hover:bg-[#F6F6F6] disabled:bg-white/60 sm:min-h-10 sm:w-auto sm:px-4 sm:text-[13px]"
              >
                <RotateCw
                  size={14}
                  strokeWidth={2}
                  className={aiRegenerating ? 'animate-spin' : ''}
                  aria-hidden="true"
                />
                {isTr ? 'Yeniden öner' : 'Regenerate'}
              </button>
              {toneSelect}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onRegenerateAi()}
                disabled={aiLoading || aiRegenerating}
                className="bz-btn-primary w-full sm:min-h-10 sm:w-auto sm:px-5 sm:text-[13px]"
              >
                {aiRegenerating ? (
                  <Loader2 size={15} strokeWidth={2} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles size={15} strokeWidth={2} aria-hidden="true" />
                )}
                {isTr ? 'Taslak oluştur' : 'Generate draft'}
              </button>
              {toneSelect}
            </>
          )}
        </div>
      )}
      {!aiDisabledByAdmin && hasSuggestion && suggestionRisk.blocked && (
        <ReplyRiskNotice risk={suggestionRisk} locale={isTr ? 'tr' : 'en'} className="mt-3" />
      )}
      {!aiDisabledByAdmin && hasSuggestion && !confirmResponsibility && (
        <p className="mt-2.5 text-[12px] leading-[1.5] text-[#737373]">
          {isTr
            ? '"Olduğu gibi gönder" için aşağıdaki sorumluluk onayını işaretleyin.'
            : 'To use "Send as is", tick the responsibility confirmation below.'}
        </p>
      )}
    </div>
  );
}

/* ============================================================================
 * Reply composer card — docked at the bottom of the detail pane on lg (outside
 * the scroll area, so it can never cover content), inline on mobile.
 * ========================================================================== */

interface ReplyComposerCardProps {
  feedback: FeedbackRow;
  locale: Locale;
  replyDraft: string;
  setReplyDraft: (v: string) => void;
  sendEmail: boolean;
  setSendEmail: (v: boolean) => void;
  confirmResponsibility: boolean;
  setConfirmResponsibility: (v: boolean) => void;
  sendingReply: boolean;
  onSendReply: () => void;
  replyNotice: { msg: string; tone: ReplyTone } | null;
  /** "AI taslağı" in the header; omitted when Pulse AI is not offered. */
  onAiDraft?: () => void;
  aiBusy?: boolean;
  /** A draft already exists: the button only moves it into the reply box. */
  hasAiDraft?: boolean;
}

export function ReplyComposerCard({
  feedback: active,
  locale,
  replyDraft,
  setReplyDraft,
  sendEmail,
  setSendEmail,
  confirmResponsibility,
  setConfirmResponsibility,
  sendingReply,
  onSendReply,
  replyNotice,
  onAiDraft,
  aiBusy = false,
  hasAiDraft = false,
}: ReplyComposerCardProps) {
  const isTr = locale === 'tr';
  const customerFirst = (active.customerName ?? (isTr ? 'müşteri' : 'customer')).split(' ')[0];
  const willEmail = sendEmail && Boolean(active.customerEmail);
  // §48 — live risk preview; a risky draft can't be sent (server re-checks).
  const risk = useReplyRisk(replyDraft);
  const canSend = Boolean(replyDraft.trim()) && !sendingReply && confirmResponsibility && !risk.blocked;

  // Auto-grow on every draft change — typing, but also "Yanıta aktar", the
  // failed-reply retry refill and the draft clearing when another review is
  // selected (an onInput-only resize left a tall empty box behind). lg:
  // capped at 200px (the docked composer must not eat the reading area);
  // mobile: up to half the viewport.
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    if (!replyDraft) {
      el.style.height = ''; // empty → back to the class size (rows / lg idle)
      return;
    }
    const cap =
      window.innerWidth >= 1024 ? 200 : Math.min(480, Math.round(window.innerHeight * 0.5));
    el.style.height = `${Math.min(el.scrollHeight + 2, cap)}px`;
  }, [replyDraft]);

  // lg idle: until the owner touches the composer (focus, click) or there is
  // a draft / notice, only the label row and a one-line box show; the e-mail
  // row, the consent and Send appear on first touch. The docked composer used
  // to take half of the detail card on laptop screens before anyone typed.
  // It stays open once touched (no collapse on blur: a click on the consent
  // label would otherwise hit a row that just disappeared).
  const [engaged, setEngaged] = useState(false);
  useEffect(() => {
    setEngaged(false);
  }, [active.id]);
  const idle = !engaged && !replyDraft && !replyNotice && !sendingReply;
  const hideIdle = idle ? 'lg:hidden' : '';

  return (
    // lg: column flex item of the docked footer — only the textarea shrinks
    // (min 44px, it then scrolls internally), every other row keeps its
    // height, so Send stays visible however long the draft gets.
    <div
      className="lg:flex lg:min-h-0 lg:flex-col"
      data-composer-idle={idle ? 'true' : undefined}
      onFocus={() => setEngaged(true)}
      onPointerDown={() => setEngaged(true)}
    >
      <div className="flex items-center justify-between gap-2 lg:shrink-0">
        <label htmlFor={REPLY_TEXTAREA_ID} className="text-[14px] font-medium text-pn-ink">
          {isTr ? 'Yanıtınız' : 'Your reply'}
        </label>
        <span className="flex items-center gap-2">
          {onAiDraft && (
            <button
              type="button"
              onClick={() => {
                onAiDraft();
                focusReplyTextarea();
              }}
              disabled={aiBusy}
              title={
                hasAiDraft
                  ? isTr
                    ? 'Hazır taslağı yanıt kutusuna aktarır'
                    : 'Moves the ready draft into the reply box'
                  : isTr
                    ? 'Pulse AI bu yorum için bir yanıt taslağı yazar; siz göndermeden hiçbir şey gitmez'
                    : 'Pulse AI writes a reply draft for this review; nothing is sent until you send it'
              }
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-pn-ink px-3.5 text-[13px] font-medium text-white transition-colors duration-200 hover:bg-pn-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-ink focus-visible:ring-offset-2 active:scale-[.97] disabled:opacity-60 max-sm:min-h-[44px]"
            >
              {aiBusy ? (
                <Loader2 size={14} strokeWidth={2} className="animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles size={14} strokeWidth={2} className="text-[#C6F24E]" aria-hidden="true" />
              )}
              {hasAiDraft ? (isTr ? 'Taslağı aktar' : 'Use draft') : isTr ? 'AI taslağı' : 'AI draft'}
            </button>
          )}
          <ReplyTemplatesMenu
            locale={isTr ? 'tr' : 'en'}
            draft={replyDraft}
            onInsert={(text) => {
              setReplyDraft(replyDraft.trim() ? `${replyDraft.trimEnd()}\n\n${text}` : text);
              focusReplyTextarea();
            }}
          />
          <span className={`text-[12px] tabular-nums text-[#9A9A9A] ${hideIdle}`} aria-live="polite">
            {replyDraft.length} / {REPLY_MAX_LENGTH}
          </span>
        </span>
      </div>
      <textarea
        ref={textareaRef}
        id={REPLY_TEXTAREA_ID}
        rows={2}
        maxLength={REPLY_MAX_LENGTH}
        aria-describedby="reply-textarea-hint"
        aria-invalid={risk.blocked || undefined}
        value={replyDraft}
        onChange={(e) => setReplyDraft(e.target.value)}
        onKeyDown={(e) => {
          // Cmd/Ctrl+Enter → gönder. Empty / consent / sending guards live in
          // onSendReply too.
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            if (canSend) onSendReply();
          }
        }}
        placeholder={isTr ? `Merhaba ${customerFirst}, …` : `Hi ${customerFirst}, …`}
        inputMode="text"
        enterKeyHint="send"
        autoCorrect="on"
        spellCheck={true}
        className={`mt-2 max-h-[480px] min-h-[96px] w-full resize-none overflow-y-auto rounded-[20px] border-0 bg-[#F6F6F6] px-4 py-3 text-[16px] leading-[1.55] text-pn-ink transition-shadow duration-200 placeholder:text-[#9A9A9A] focus:outline-none focus:shadow-[0_0_0_2px_#111110] sm:text-[14px] lg:max-h-[200px] lg:min-h-[48px] lg:shrink ${
          idle ? 'lg:h-12' : ''
        }`}
      />
      <ReplyRiskNotice risk={risk} locale={isTr ? 'tr' : 'en'} className="mt-2 lg:shrink-0" />
      <p id="reply-textarea-hint" className="sr-only">
        {isTr
          ? 'Cmd veya Ctrl + Enter ile gönderebilirsiniz. En fazla 2000 karakter.'
          : 'Press Cmd or Ctrl + Enter to send. Up to 2,000 characters.'}
      </p>

      {/* Mounted only when the customer left an e-mail (FeedbackDetail canReply, §58). */}
      <div className={`mt-2 rounded-[16px] bg-[#F6F6F6] px-3.5 py-2.5 text-[13px] lg:shrink-0 lg:py-2 ${hideIdle}`}>
        {/* §38.238 — uzun e-posta checkbox'ı ezmesin: items-start + shrink-0
            + min-w-0 break-words. */}
        <label className="flex cursor-pointer items-start gap-2 text-pn-ink">
          <input
            type="checkbox"
            checked={sendEmail}
            onChange={(e) => setSendEmail(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-pn-accent"
          />
          <Mail size={14} className="mt-0.5 shrink-0 text-[#737373]" aria-hidden="true" />
          <span className="min-w-0 break-words">
            {isTr ? 'Müşteriye e-posta gönder' : 'Email the customer'}
            <span className="ml-1 text-[#737373]">· {active.customerEmail}</span>
          </span>
        </label>
      </div>

      {/* §45 — Per-message sorumluluk onayı. Her gönderimde yeniden
          işaretlenmeli (başarılı gönderim + yorum değişiminde parent
          sıfırlar). Metin ve link aynen korunur. */}
      <label className={`mt-2.5 flex cursor-pointer items-start gap-2 px-0.5 text-[12px] leading-[1.5] text-[#737373] lg:shrink-0 ${hideIdle}`}>
        <input
          type="checkbox"
          checked={confirmResponsibility}
          onChange={(e) => setConfirmResponsibility(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-pn-accent"
        />
        <span>
          {isTr ? (
            <>
              Bu yanıtın içeriğinden bizzat sorumlu olduğumu, tehdit, hakaret, iftira
              veya yasa dışı bir ifade içermediğini onaylıyorum (
              <Link
                href={`/${locale}/kabul-edilebilir-kullanim`}
                target="_blank"
                rel="noopener"
                className="font-medium text-pn-ink underline-offset-2 hover:underline"
              >
                Kabul Edilebilir Kullanım Politikası
              </Link>
              ).
            </>
          ) : (
            <>
              I confirm I am solely responsible for this reply and that it does not
              contain a threat, insult, defamation, or unlawful statement (
              <Link
                href={`/${locale}/kabul-edilebilir-kullanim`}
                target="_blank"
                rel="noopener"
                className="font-medium text-pn-ink underline-offset-2 hover:underline"
              >
                Acceptable Use Policy
              </Link>
              ).
            </>
          )}
        </span>
      </label>

      <div className={`mt-3 flex items-center justify-between gap-3 lg:shrink-0 ${hideIdle}`}>
        <p
          role="status"
          aria-live="polite"
          className={`min-w-0 text-[13px] leading-[1.45] ${
            replyNotice?.tone === 'success'
              ? 'text-[#23863A]'
              : replyNotice?.tone === 'error'
                ? 'text-[#D92D20]'
                : 'text-[#737373]'
          }`}
        >
          {replyNotice?.msg}
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden text-[12px] text-[#9A9A9A] sm:inline" aria-hidden="true">
            ⌘ Enter
          </span>
          <button
            type="button"
            onClick={onSendReply}
            disabled={!canSend}
            title={
              !replyDraft.trim()
                ? isTr
                  ? 'Önce bir yanıt yazın'
                  : 'Write a reply first'
                : risk.blocked
                  ? isTr
                    ? 'Bu yanıt gönderilemez — kırmızı uyarıya bakın'
                    : "This reply can't be sent — see the red warning"
                : !confirmResponsibility
                  ? isTr
                    ? 'Göndermeden önce sorumluluk onayını işaretleyin'
                    : 'Confirm the responsibility checkbox before sending'
                  : sendingReply
                    ? isTr
                      ? 'Gönderiliyor…'
                      : 'Sending…'
                    : undefined
            }
            className="bz-btn-primary sm:min-h-10 sm:px-5"
          >
            {sendingReply ? (
              <Loader2 size={15} strokeWidth={2} className="animate-spin" aria-hidden="true" />
            ) : willEmail ? (
              <Mail size={15} strokeWidth={2} aria-hidden="true" />
            ) : (
              <Send size={15} strokeWidth={2} aria-hidden="true" />
            )}
            {willEmail
              ? isTr
                ? 'E-posta ile gönder'
                : 'Send as email'
              : isTr
                ? 'Dahili kaydet'
                : 'Save internal'}
          </button>
        </div>
      </div>
    </div>
  );
}
