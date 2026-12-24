'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { APSwitch, Modal } from '@/components/ui';
import PlanLockedNotice from '@/components/dashboard/plan/PlanLockedNotice';
import { formatFullDateTimeInTimeZone, resolveDisplayTimeZone } from '@/lib/timezone';
import type { AutoReplyScope } from '@/lib/google-auto-reply-rules';

export interface AutoReplyState {
  enabled: boolean;
  since: string | null;
  scope: AutoReplyScope;
  confirmedAt: string | null;
  pulseAiEnabled: boolean;
  sent: number;
  waiting: number;
}

function errorMessage(code: unknown, isTr: boolean): string {
  switch (code) {
    case 'PULSE_AI_DISABLED':
      return isTr ? 'Otomatik yanıt Pulse AI modülüyle çalışır.' : 'Auto-reply needs the Pulse AI module.';
    case 'REPLY_UNAVAILABLE':
      return isTr ? 'Google yanıt özelliği şu an kullanılamıyor.' : 'Google replies are not available right now.';
    case 'CONSENT_REQUIRED':
      return isTr ? 'Yanıtların sorumluluğunu onaylayın.' : 'Confirm that you are responsible for the replies.';
    case 'GOOGLE_NOT_CONNECTED':
    case 'GOOGLE_LOCATION_NOT_SELECTED':
      return isTr ? 'Önce Google bağlantısını ve konumu tamamlayın.' : 'Connect Google and pick the location first.';
    default:
      return isTr ? 'Ayar kaydedilemedi. Yeniden deneyin.' : 'The setting could not be saved. Try again.';
  }
}

/** Google auto-reply setting (CLAUDE.md §54 "Otomatik yanıt"). */
export function AutoReplyDialog({
  restaurantId,
  locale,
  canWrite,
  onClose,
  onSaved,
}: {
  restaurantId: string;
  locale: 'tr' | 'en';
  canWrite: boolean;
  onClose: () => void;
  onSaved: (state: AutoReplyState) => void;
}) {
  const isTr = locale === 'tr';
  const api = `/api/restaurants/${restaurantId}/google/business/auto-reply`;
  const [state, setState] = useState<AutoReplyState | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [scope, setScope] = useState<AutoReplyScope>('positive');
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(api)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const s: AutoReplyState | undefined = data?.autoReply;
        if (!s) {
          setLoadFailed(true);
          return;
        }
        setState(s);
        setEnabled(s.enabled);
        setScope(s.scope);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  const dirty = Boolean(state) && (enabled !== state!.enabled || (enabled && scope !== state!.scope));
  // A new consent is needed whenever the setting starts answering reviews
  // or changes which reviews it answers.
  const needsConsent = enabled && dirty;
  const locked = Boolean(state) && !state!.pulseAiEnabled && !state!.enabled;

  const save = async () => {
    if (!state || saving || !dirty) return;
    if (needsConsent && !confirmed) {
      setError(errorMessage('CONSENT_REQUIRED', isTr));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(api, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled, scope, ...(needsConsent ? { confirmResponsibility: true } : {}) }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.autoReply) {
        setError(errorMessage(data?.code, isTr));
        return;
      }
      onSaved(data.autoReply);
      onClose();
    } catch {
      setError(isTr ? 'Bağlantı kurulamadı. Yeniden deneyin.' : 'Connection error. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const since =
    state?.enabled && state.since ? formatFullDateTimeInTimeZone(state.since, locale, resolveDisplayTimeZone()) : null;

  return (
    <Modal
      title={isTr ? 'Otomatik yanıt' : 'Auto-reply'}
      onClose={onClose}
      size={560}
      closeGuard={() => dirty}
      closeConfirm={
        isTr
          ? undefined
          : { title: 'Discard changes?', body: 'Your changes will not be saved.', confirm: 'Discard', cancel: 'Keep editing' }
      }
      footer={
        <div className="w-full space-y-3">
          {needsConsent && (
            <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-[13px] leading-[1.5] text-pn-muted">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-px h-[18px] w-[18px] shrink-0 accent-pn-accent"
              />
              <span>
                {isTr
                  ? 'Otomatik gönderilen her yanıtın işletmem adına yayınlandığını ve içeriğinden işletme olarak sorumlu olduğumu kabul ediyorum ('
                  : 'I accept that every automatic reply is published on behalf of my business and that the business is responsible for its content ('}
                <Link
                  href={`/${locale}/kabul-edilebilir-kullanim`}
                  target="_blank"
                  rel="noopener"
                  className="font-medium text-pn-ink underline-offset-2 hover:underline"
                >
                  {isTr ? 'Kabul Edilebilir Kullanım Politikası' : 'Acceptable Use Policy'}
                </Link>
                ).
              </span>
            </label>
          )}
          {/* What is missing (the consent) is said on press, next to it. */}
          {error && (
            <p role="alert" className="text-[14px] text-pn-negative">
              {error}
            </p>
          )}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => (dirty ? void save() : onClose())}
              disabled={!state || saving || !canWrite || (enabled && locked)}
              aria-busy={saving || undefined}
              className="bz-btn-primary max-sm:w-full"
            >
              {dirty ? (isTr ? 'Ayarı kaydet' : 'Save the setting') : isTr ? 'Tamam' : 'Done'}
            </button>
          </div>
        </div>
      }
    >
      {!state ? (
        loadFailed ? (
          <p role="alert" className="text-[14px] text-pn-ink">
            {isTr ? 'Ayar okunamadı. Pencereyi kapatıp yeniden açın.' : 'The setting could not be read. Close and reopen this window.'}
          </p>
        ) : (
          <p className="py-6 text-[14px] text-pn-muted">{isTr ? 'Yükleniyor' : 'Loading'}</p>
        )
      ) : (
        <div className="space-y-4">
          <p className="text-[14px] leading-[1.55] text-pn-muted">
            {isTr
              ? 'Yeni gelen Google yorumlarına AI, yanıt ayarlarınızla ve yorumun dilinde yanıt yazıp gönderir.'
              : 'New Google reviews get an AI reply, written with your reply settings and in the review’s language, and published.'}
          </p>
          {locked && <PlanLockedNotice module="pulseAi" locale={locale} variant="inline" />}

          <APSwitch
            checked={enabled}
            onChange={(v) => {
              setEnabled(v);
              setConfirmed(false);
              setError(null);
            }}
            disabled={!canWrite || (locked && !enabled)}
            label={isTr ? 'Yeni yorumlara otomatik yanıt gönder' : 'Send automatic replies to new reviews'}
            sublabel={
              since
                ? isTr
                  ? `${since} tarihinden beri açık. ${state.sent} yanıt gönderildi.`
                  : `On since ${since}. ${state.sent} replies sent.`
                : isTr
                  ? 'Yalnız açtığınız andan sonra gelen yorumlar yanıtlanır.'
                  : 'Only reviews that arrive after you turn it on are answered.'
            }
          />

          {enabled && (
            <fieldset className="space-y-2">
              <legend className="sr-only">{isTr ? 'Hangi yorumlar' : 'Which reviews'}</legend>
              {(
                [
                  {
                    id: 'positive',
                    title: isTr ? 'Yalnız 4–5 yıldız' : '4–5 stars only',
                    body: isTr
                      ? '1–3 yıldızlı yorumlar için AI taslağı hazırlanır; siz kontrol edip gönderirsiniz.'
                      : 'For 1–3 star reviews an AI draft is prepared; you check it and send it.',
                  },
                  {
                    id: 'all',
                    title: isTr ? 'Tüm puanlar' : 'All ratings',
                    body: isTr
                      ? '1–3 yıldızlı şikâyetlere de onay beklemeden yanıt gider. Sonradan düzenleyebilir ya da silebilirsiniz.'
                      : 'Complaints (1–3 stars) are answered too, without waiting. You can edit or delete the reply later.',
                  },
                ] as const
              ).map((option) => (
                <label
                  key={option.id}
                  className="flex cursor-pointer items-start gap-3 rounded-[18px] border border-pn-line-strong p-3.5 transition-colors hover:border-pn-ink has-[input:checked]:border-pn-ink has-[input:checked]:bg-pn-accent-soft has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-pn-accent"
                >
                  <input
                    type="radio"
                    name="auto-reply-scope"
                    checked={scope === option.id}
                    onChange={() => {
                      setScope(option.id);
                      setConfirmed(false);
                    }}
                    disabled={!canWrite}
                    className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-pn-ink"
                  />
                  <span className="min-w-0">
                    <span className="block text-[15px] font-medium text-pn-ink">{option.title}</span>
                    <span className="mt-0.5 block text-[14px] leading-[1.45] text-pn-muted">{option.body}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}

          <ul className="space-y-1.5 border-t border-pn-line pt-4 text-[13px] leading-[1.55] text-pn-muted">
            <li>
              {isTr
                ? 'Yeni yorumlar yaklaşık 15 dakikada bir kontrol edilir.'
                : 'New reviews are checked about every 15 minutes.'}
            </li>
            <li>
              {isTr
                ? 'Yasaklı ifade, bağlantı, kişisel veri ya da riskli içerik varsa yanıt gönderilmez; taslak olarak sizi bekler.'
                : 'A reply with a banned phrase, link, personal data or risky content is not sent; it waits for you as a draft.'}
            </li>
            <li>
              {isTr
                ? 'Siz yanıtladığınız yoruma otomatik yanıt gitmez. Kapatınca sırada bekleyen yanıtlar da gönderilmez.'
                : 'A review you answered yourself never gets an automatic reply. Turning it off also stops replies waiting in the queue.'}
            </li>
          </ul>

          {state.waiting > 0 && (
            <p className="text-[14px] text-pn-ink">
              {isTr
                ? `${state.waiting} yorumun taslağı onayınızı bekliyor (Yanıtsız sekmesinde).`
                : `${state.waiting} review drafts wait for your approval (Unreplied tab).`}
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
