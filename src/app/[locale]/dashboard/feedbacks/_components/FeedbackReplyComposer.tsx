'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import type { Locale } from '@/lib/translations';
import { ReplyRiskNotice, useReplyRisk } from '@/components/reply/ReplyRiskNotice';
import { ReplyTemplatesMenu } from '@/components/reply/ReplyTemplatesMenu';
import { ReplyToneSelect } from '@/components/reply/ReplyToneSelect';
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
 * Pulse AI draft — a plain part of the scrollable detail body, above the reply
 * box. Nothing is sent until the owner sends it.
 * ========================================================================== */

interface PulseAiSuggestionProps {
  locale: Locale;
  aiLoading: boolean;
  aiRegenerating: boolean;
  aiSuggestion: string;
  aiSource: AiSource;
  aiFromBackground: boolean;
  aiTone: AiTone;
  setAiTone: (v: AiTone) => void;
  /** Pass the tone when it was just changed — the page's state is not updated yet. */
  onRegenerateAi: (tone?: AiTone) => void;
  /** Without the §45 tick this moves the draft down and asks for it. */
  onUseAiAndSend: () => void;
  onCopyAiToDraft: () => void;
  sendingReply: boolean;
}

export function PulseAiSuggestion({
  locale,
  aiLoading,
  aiRegenerating,
  aiSuggestion,
  aiSource,
  aiFromBackground,
  aiTone,
  setAiTone,
  onRegenerateAi,
  onUseAiAndSend,
  onCopyAiToDraft,
  sendingReply,
}: PulseAiSuggestionProps) {
  const isTr = locale === 'tr';
  const hasSuggestion = !aiLoading && Boolean(aiSuggestion);
  const isTemplate = aiSource === 'template' || aiSource === 'template-fallback';
  // §48 — an AI draft goes through the same gate as a typed reply.
  const suggestionRisk = useReplyRisk(hasSuggestion ? aiSuggestion : '');

  // A saved draft being read, or a first draft being written: lines of text to
  // come. With a draft on screen, "Yeniden yaz" keeps it until the new one is in.
  const waiting = aiLoading || (aiRegenerating && !aiSuggestion);
  const state = aiRegenerating
    ? isTr
      ? 'Yazılıyor'
      : 'Writing'
    : isTemplate
      ? isTr
        ? 'Hazır şablon'
        : 'Ready-made template'
      : aiFromBackground
        ? isTr
          ? 'Kayıtlı'
          : 'Saved'
        : null;

  return (
    <section className="mt-6 border-t border-pn-line pt-5">
      <h3 className="flex items-baseline gap-2 text-[15px] font-medium text-pn-ink">
        {isTr ? 'AI taslağı' : 'AI draft'}
        {state && (
          <span className="text-[13px] font-normal text-pn-muted" role="status">
            {state}
          </span>
        )}
      </h3>

      {waiting ? (
        <div className="mt-3 space-y-2" aria-hidden="true">
          <SkBox className="h-3 w-full" />
          <SkBox className="h-3 w-[88%]" />
          <SkBox className="h-3 w-[60%]" />
        </div>
      ) : (
        <p className="mt-2 max-w-[68ch] whitespace-pre-line break-words text-[15px] leading-[1.6] text-pn-ink">
          {aiSuggestion}
        </p>
      )}

      {!waiting && isTemplate && (
        <p className="mt-2 text-[13px] leading-[1.5] text-pn-warn">
          {isTr
            ? 'AI şu an yanıt vermiyor. Biraz sonra yeniden yazdırabilirsiniz.'
            : 'AI is not responding right now. You can have it rewritten a little later.'}
        </p>
      )}

      {hasSuggestion && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onCopyAiToDraft();
              focusReplyTextarea();
            }}
            className="bz-btn"
          >
            {isTr ? 'Yanıta aktar' : 'Copy to reply'}
          </button>
          <button
            type="button"
            onClick={() => onRegenerateAi()}
            disabled={aiRegenerating}
            aria-busy={aiRegenerating || undefined}
            className="bz-btn"
          >
            {isTr ? 'Yeniden yaz' : 'Rewrite'}
          </button>
          <ReplyToneSelect
            value={aiTone}
            onChange={(next) => {
              setAiTone(next);
              // A new tone rewrites the draft on screen (no extra click).
              if (!aiRegenerating) onRegenerateAi(next);
            }}
            disabled={aiRegenerating}
            isTr={isTr}
          />
          <button
            type="button"
            onClick={onUseAiAndSend}
            disabled={sendingReply || suggestionRisk.blocked}
            className="min-h-11 px-2 text-[14px] text-pn-ink underline underline-offset-4 disabled:text-pn-muted disabled:no-underline"
          >
            {isTr ? 'Olduğu gibi gönder' : 'Send as is'}
          </button>
        </div>
      )}
      {hasSuggestion && suggestionRisk.blocked && (
        <ReplyRiskNotice risk={suggestionRisk} locale={isTr ? 'tr' : 'en'} className="mt-3" />
      )}
    </section>
  );
}

/* ============================================================================
 * Reply box — docked at the bottom of the detail pane on lg (outside the
 * scroll area, so it can never cover content), inline on phones.
 * ========================================================================== */

interface ReplyComposerProps {
  feedback: FeedbackRow;
  locale: Locale;
  replyDraft: string;
  setReplyDraft: (v: string) => void;
  sendEmail: boolean;
  setSendEmail: (v: boolean) => void;
  confirmResponsibility: boolean;
  setConfirmResponsibility: (v: boolean) => void;
  /** Counts up when something outside the box needs the confirmation ticked. */
  consentAsked?: number;
  sendingReply: boolean;
  onSendReply: () => void;
  replyNotice: { msg: string; tone: ReplyTone } | null;
  /** "AI taslağı" beside the label; omitted when Pulse AI is not offered. */
  onAiDraft?: () => void;
  aiBusy?: boolean;
  /** A draft already exists: the button only moves it into the reply box. */
  hasAiDraft?: boolean;
}

export function ReplyComposer({
  feedback: active,
  locale,
  replyDraft,
  setReplyDraft,
  sendEmail,
  setSendEmail,
  confirmResponsibility,
  setConfirmResponsibility,
  consentAsked = 0,
  sendingReply,
  onSendReply,
  replyNotice,
  onAiDraft,
  aiBusy = false,
  hasAiDraft = false,
}: ReplyComposerProps) {
  const isTr = locale === 'tr';
  const customerFirst = (active.customerName ?? '').trim().split(' ')[0];
  const willEmail = sendEmail && Boolean(active.customerEmail);
  // §48 — live risk preview; a risky draft can't be sent (server re-checks).
  const risk = useReplyRisk(replyDraft);
  // What is missing, said after a press on Send (never a grey button).
  const [missing, setMissing] = useState<'text' | 'consent' | null>(null);
  const consentRef = useRef<HTMLInputElement>(null);

  // Auto-grow on every draft change — typing, but also "Yanıta aktar", the
  // failed-reply refill and the draft clearing when another review is
  // selected (an onInput-only resize left a tall empty box behind). lg:
  // capped at 200px (the docked box must not eat the reading area);
  // phones: up to half the viewport.
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    if (!replyDraft) {
      el.style.height = ''; // empty → back to the class size
      return;
    }
    const cap =
      window.innerWidth >= 1024 ? 200 : Math.min(480, Math.round(window.innerHeight * 0.5));
    el.style.height = `${Math.min(el.scrollHeight + 2, cap)}px`;
  }, [replyDraft]);

  // Idle: until the owner touches the box (focus, click) or there is a draft /
  // notice, only the label row and a one-line field show; the e-mail row, the
  // consent and Send appear on first touch. It stays open once touched (no
  // collapse on blur: a click on the consent label would otherwise hit a row
  // that just disappeared).
  const [engaged, setEngaged] = useState(false);
  useEffect(() => {
    setEngaged(false);
    setMissing(null);
  }, [active.id]);
  const idle = !engaged && !replyDraft && !replyNotice && !sendingReply;
  const hideIdle = idle ? 'hidden' : '';

  const askConsent = () => {
    setEngaged(true);
    setMissing('consent');
    requestAnimationFrame(() => {
      consentRef.current?.focus();
      consentRef.current?.scrollIntoView({ block: 'nearest' });
    });
  };
  const askedRef = useRef(consentAsked);
  useEffect(() => {
    if (askedRef.current === consentAsked) return;
    askedRef.current = consentAsked;
    askConsent();
  }, [consentAsked]);

  const trySend = () => {
    if (sendingReply) return;
    if (!replyDraft.trim()) {
      setMissing('text');
      textareaRef.current?.focus();
    } else if (risk.blocked) {
      textareaRef.current?.focus();
    } else if (!confirmResponsibility) {
      askConsent();
    } else {
      setMissing(null);
      onSendReply();
    }
  };

  const link = (
    <Link
      href={`/${locale}/kabul-edilebilir-kullanim`}
      target="_blank"
      rel="noopener"
      className="text-pn-ink underline underline-offset-2"
    >
      {isTr ? 'Kabul Edilebilir Kullanım Politikası' : 'Acceptable Use Policy'}
    </Link>
  );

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
      <div className="flex min-h-11 items-center justify-between gap-2 lg:shrink-0">
        <label htmlFor={REPLY_TEXTAREA_ID} className="text-[15px] font-medium text-pn-ink">
          {isTr ? 'Yanıtınız' : 'Your reply'}
        </label>
        <span className="-mr-3 flex items-center">
          {onAiDraft && (
            <button
              type="button"
              onClick={() => {
                onAiDraft();
                focusReplyTextarea();
              }}
              disabled={aiBusy}
              aria-busy={aiBusy || undefined}
              title={
                hasAiDraft
                  ? isTr
                    ? 'Hazır taslağı yanıt kutusuna aktarır'
                    : 'Moves the ready draft into the reply box'
                  : isTr
                    ? 'Pulse AI bu yorum için bir yanıt taslağı yazar; siz göndermeden hiçbir şey gitmez'
                    : 'Pulse AI writes a reply draft for this review; nothing is sent until you send it'
              }
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[14px] font-medium text-pn-ink transition-colors duration-150 hover:bg-[#F6F6F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pn-ink disabled:text-pn-muted"
            >
              <Sparkles size={15} aria-hidden="true" />
              {aiBusy
                ? isTr
                  ? 'Yazılıyor'
                  : 'Writing'
                : hasAiDraft
                  ? isTr
                    ? 'Taslağı aktar'
                    : 'Use draft'
                  : isTr
                    ? 'AI taslağı'
                    : 'AI draft'}
            </button>
          )}
          <ReplyTemplatesMenu
            locale={isTr ? 'tr' : 'en'}
            draft={replyDraft}
            triggerClassName="bg-transparent !text-[14px] min-h-11 px-3 hover:bg-[#F6F6F6]"
            onInsert={(text) => {
              setReplyDraft(replyDraft.trim() ? `${replyDraft.trimEnd()}\n\n${text}` : text);
              focusReplyTextarea();
            }}
          />
        </span>
      </div>
      <textarea
        ref={textareaRef}
        id={REPLY_TEXTAREA_ID}
        rows={2}
        maxLength={REPLY_MAX_LENGTH}
        aria-describedby="reply-textarea-hint"
        aria-invalid={risk.blocked || missing === 'text' || undefined}
        value={replyDraft}
        onChange={(e) => {
          setReplyDraft(e.target.value);
          if (missing === 'text') setMissing(null);
        }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            trySend();
          }
        }}
        placeholder={
          customerFirst
            ? isTr
              ? `Merhaba ${customerFirst}, …`
              : `Hi ${customerFirst}, …`
            : isTr
              ? 'Merhaba, …'
              : 'Hello, …'
        }
        inputMode="text"
        enterKeyHint="send"
        autoCorrect="on"
        spellCheck={true}
        className={`bz-input mt-1 max-h-[480px] w-full resize-none overflow-y-auto text-[16px] leading-[1.55] sm:text-[15px] lg:max-h-[200px] lg:shrink ${
          idle ? '!h-12 !min-h-12 !py-3' : 'lg:!min-h-[64px]'
        }`}
      />
      {missing === 'text' && (
        <p role="alert" className="mt-1.5 text-[13px] text-pn-negative lg:shrink-0">
          {isTr ? 'Önce yanıtınızı yazın.' : 'Write your reply first.'}
        </p>
      )}
      <ReplyRiskNotice risk={risk} locale={isTr ? 'tr' : 'en'} className="mt-2 lg:shrink-0" />
      <p id="reply-textarea-hint" className="sr-only">
        {isTr
          ? 'Cmd veya Ctrl + Enter ile gönderebilirsiniz. En fazla 2000 karakter.'
          : 'Press Cmd or Ctrl + Enter to send. Up to 2,000 characters.'}
      </p>
      {replyDraft.length > REPLY_MAX_LENGTH - 200 && (
        <p className="mt-1.5 text-[13px] tabular-nums text-pn-muted lg:shrink-0" aria-live="polite">
          {replyDraft.length} / {REPLY_MAX_LENGTH}
        </p>
      )}

      {/* Mounted only when the customer left an e-mail (FeedbackDetail canReply, §58). */}
      <div className={`mt-1 text-[13px] leading-[1.5] lg:shrink-0 ${hideIdle}`}>
        <label className="flex min-h-11 cursor-pointer items-start gap-2.5 py-2.5 text-pn-ink lg:min-h-0 lg:py-1.5">
          <input
            type="checkbox"
            checked={sendEmail}
            onChange={(e) => setSendEmail(e.target.checked)}
            className="mt-px h-[18px] w-[18px] shrink-0 accent-pn-accent"
          />
          <span className="min-w-0 break-words">
            {isTr ? 'E-postayla gönder:' : 'Send by e-mail:'}{' '}
            <span className="text-pn-muted">{active.customerEmail}</span>
          </span>
        </label>

        {/* §45 — per-message responsibility confirmation. Ticked anew for every
            send (the page resets it after a send and on every other review). */}
        <label className="flex min-h-11 cursor-pointer items-start gap-2.5 py-2.5 text-pn-muted lg:min-h-0 lg:py-1.5">
          <input
            ref={consentRef}
            type="checkbox"
            checked={confirmResponsibility}
            onChange={(e) => {
              setConfirmResponsibility(e.target.checked);
              if (e.target.checked && missing === 'consent') setMissing(null);
            }}
            aria-invalid={missing === 'consent' || undefined}
            aria-describedby={missing === 'consent' ? 'reply-consent-error' : undefined}
            className="mt-px h-[18px] w-[18px] shrink-0 accent-pn-accent"
          />
          <span>
            {isTr ? (
              <>
                Bu yanıtın içeriğinden bizzat sorumlu olduğumu, tehdit, hakaret, iftira veya yasa dışı bir ifade
                içermediğini onaylıyorum ({link}).
              </>
            ) : (
              <>
                I confirm I am solely responsible for this reply and that it does not contain a threat, insult,
                defamation, or unlawful statement ({link}).
              </>
            )}
          </span>
        </label>
        {missing === 'consent' && (
          <p id="reply-consent-error" role="alert" className="pb-1 text-pn-negative">
            {isTr ? 'Göndermek için bu onayı işaretleyin.' : 'Tick this confirmation to send.'}
          </p>
        )}
      </div>

      <div className={`mt-2 flex items-center justify-between gap-3 max-sm:flex-col-reverse max-sm:items-stretch lg:shrink-0 ${hideIdle}`}>
        <p
          role="status"
          aria-live="polite"
          className={`min-w-0 text-[14px] leading-[1.45] empty:hidden ${
            replyNotice?.tone === 'success'
              ? 'text-pn-positive'
              : replyNotice?.tone === 'error'
                ? 'text-pn-negative'
                : 'text-pn-muted'
          }`}
        >
          {replyNotice?.msg}
        </p>
        <button
          type="button"
          onClick={trySend}
          disabled={sendingReply}
          aria-busy={sendingReply || undefined}
          title={isTr ? 'Ctrl ya da Cmd + Enter' : 'Ctrl or Cmd + Enter'}
          className="bz-btn-primary shrink-0 sm:ml-auto"
        >
          {willEmail ? (isTr ? 'Yanıtı gönder' : 'Send reply') : isTr ? 'Yanıtı kaydet' : 'Save reply'}
        </button>
      </div>
    </div>
  );
}
