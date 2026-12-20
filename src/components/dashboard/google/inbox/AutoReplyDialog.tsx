'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { APSwitch, AlertBanner, Modal, RadioCard } from '@/components/ui';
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
      return isTr ? 'Ayar kaydedilemedi. Tekrar deneyin.' : 'The setting could not be saved. Try again.';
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
      setError(isTr ? 'Bağlantı hatası. Tekrar deneyin.' : 'Connection error. Try again.');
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
        <div className="space-y-3">
          {needsConsent && (
            <label className="flex cursor-pointer items-start gap-2 text-[12px] leading-relaxed text-[#737373]">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-pn-accent"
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
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className="bz-btn min-h-11 sm:min-h-10">
              {isTr ? 'Vazgeç' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={() => void save()}
              disabled={!state || saving || !canWrite || !dirty || (needsConsent && !confirmed) || (enabled && locked)}
              className="bz-btn-primary min-h-11 disabled:opacity-60 sm:min-h-9"
            >
              {saving && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
              {isTr ? 'Kaydet' : 'Save'}
            </button>
          </div>
        </div>
      }
    >
      {!state ? (
        loadFailed ? (
          <AlertBanner kind="warn">{isTr ? 'Ayar yüklenemedi. Pencereyi kapatıp tekrar açın.' : 'The setting could not be loaded. Close and reopen this window.'}</AlertBanner>
        ) : (
          <div className="flex items-center gap-2 py-6 text-[13px] text-[#737373]">
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            {isTr ? 'Yükleniyor…' : 'Loading…'}
          </div>
        )
      ) : (
        <div className="space-y-4">
          <p className="text-[13px] leading-[1.6] text-[#525252]">
            {isTr
              ? 'Açtığınız andan sonra gelen Google yorumlarına AI yanıt yazar ve Google’a gönderir. Daha önce gelen yorumlar elle kalır. Yanıtlar Yanıt ayarlarındaki ton, uzunluk, hitap ve imzayla, yorumun dilinde yazılır.'
              : 'Google reviews that arrive after you turn this on get an AI reply that is published on Google. Earlier reviews stay manual. Replies follow your reply settings (tone, length, address, signature) and the review’s language.'}
          </p>
          {error && <AlertBanner kind="warn">{error}</AlertBanner>}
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
                  ? `${since} tarihinden beri açık · ${state.sent} yanıt gönderildi`
                  : `On since ${since} · ${state.sent} replies sent`
                : isTr
                  ? 'Kapalı. Açtığınızda yalnız bundan sonra gelen yorumlar yanıtlanır.'
                  : 'Off. When turned on, only reviews that arrive afterwards are answered.'
            }
          />

          {enabled && (
            <div className="space-y-2" role="radiogroup" aria-label={isTr ? 'Hangi yorumlar' : 'Which reviews'}>
              <RadioCard
                active={scope === 'positive'}
                onClick={() => {
                  setScope('positive');
                  setConfirmed(false);
                }}
                disabled={!canWrite}
                title={isTr ? 'Yalnız 4–5 yıldız' : '4–5 stars only'}
                body={
                  isTr
                    ? '1–3 yıldızlı yorumlar için AI taslağı hemen hazırlanır; siz kontrol edip tek dokunuşla gönderirsiniz.'
                    : 'For 1–3 star reviews an AI draft is ready right away; you check it and send it with one tap.'
                }
              />
              <RadioCard
                active={scope === 'all'}
                onClick={() => {
                  setScope('all');
                  setConfirmed(false);
                }}
                disabled={!canWrite}
                title={isTr ? 'Tüm puanlar' : 'All ratings'}
                body={
                  isTr
                    ? '1–3 yıldızlı şikâyetlere de onay beklemeden yanıt gider: önce özür, ardından somut bir adım. Yanıtı sonradan düzenleyebilir ya da silebilirsiniz.'
                    : 'Complaints (1–3 stars) are answered too, without waiting: an apology first, then a concrete step. You can edit or delete the reply later.'
                }
              />
            </div>
          )}

          <ul className="space-y-1.5 rounded-[16px] bg-pn-canvas px-4 py-3 text-[13px] leading-[1.55] text-[#525252]">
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
            <p className="text-[13px] text-pn-ink">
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
