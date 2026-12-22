'use client';

import { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Loader2, MessageCircle } from 'lucide-react';
import { AlertBanner, APSwitch } from '@/components/ui';
import {
  DEFAULT_WHATSAPP_MESSAGE_EN,
  DEFAULT_WHATSAPP_MESSAGE_TR,
  WHATSAPP_BRAND_GREEN,
  WHATSAPP_MESSAGE_MAX_CHARS,
  buildWhatsAppMessage,
} from '@/lib/whatsapp';
import { PlatformCard } from './PlatformCard';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2! focus-visible:ring-pn-accent focus-visible:ring-offset-2';

/** What the owner can drop into the message; the preview shows the result. */
const FIELDS = [
  { token: '{restaurant_name}', tr: 'İşletme adı', en: 'Business name' },
  { token: '{stars}', tr: 'Yıldızlar', en: 'Stars' },
  { token: '{rating}', tr: 'Puan', en: 'Rating' },
  { token: '{reference_number}', tr: 'Kayıt no', en: 'Reference' },
] as const;

const SAMPLE = { rating: 2, reference: 'BZ-4821' };

/**
 * WhatsApp button for customers who gave 1-3 stars: a switch, the message
 * that is ready in the customer's WhatsApp, and how it will look. One card
 * on the WhatsApp page (it used to be a three-step dialog that asked for the
 * number again). The button opens WhatsApp only when the customer taps it.
 */
export function WhatsAppReviewCard({
  restaurantId,
  restaurantName,
  hasNumber,
  initialEnabled,
  initialMessage,
  locale,
  onSaved,
}: {
  restaurantId: string;
  restaurantName: string;
  /** A valid number is saved; without one the switch cannot be turned on. */
  hasNumber: boolean;
  initialEnabled: boolean;
  initialMessage: string | null;
  locale: 'tr' | 'en';
  onSaved: (next: { whatsappReviewEnabled: boolean; whatsappReviewMessage: string | null }) => void;
}) {
  const isTr = locale === 'tr';
  const fallback = isTr ? DEFAULT_WHATSAPP_MESSAGE_TR : DEFAULT_WHATSAPP_MESSAGE_EN;
  const [message, setMessage] = useState(initialMessage ?? fallback);
  const [busy, setBusy] = useState<'switch' | 'message' | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState<string | null>(null);
  const areaRef = useRef<HTMLTextAreaElement | null>(null);

  const saved = initialMessage ?? fallback;
  const dirty = message.trim() !== saved.trim();
  const preview = useMemo(
    () =>
      buildWhatsAppMessage({
        template: message,
        restaurantName,
        rating: SAMPLE.rating,
        referenceNumber: SAMPLE.reference,
        locale,
      }),
    [message, restaurantName, locale],
  );

  const save = async (kind: 'switch' | 'message', enabled: boolean, text: string) => {
    if (busy) return;
    setBusy(kind);
    setNotice('');
    setError(null);
    // The default wording is stored as "none", so it follows later changes.
    const trimmed = text.trim();
    const stored = !trimmed || trimmed === fallback ? null : trimmed;
    try {
      const response = await fetch(`/api/restaurants/${restaurantId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ whatsappReviewEnabled: enabled, whatsappReviewMessage: stored }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(
          data?.error === 'INVALID_WHATSAPP_TOGGLE'
            ? isTr
              ? 'Önce yukarıya geçerli bir numara kaydedin.'
              : 'Save a valid number above first.'
            : isTr
              ? 'Kaydedilemedi. Tekrar deneyin.'
              : 'Could not save. Try again.',
        );
        return;
      }
      if (stored === null) setMessage(fallback);
      onSaved({ whatsappReviewEnabled: enabled, whatsappReviewMessage: stored });
      setNotice(
        kind === 'message'
          ? isTr
            ? 'Mesaj kaydedildi.'
            : 'Message saved.'
          : enabled
            ? isTr
              ? 'Düğme açıldı.'
              : 'The button is on.'
            : isTr
              ? 'Düğme kapatıldı.'
              : 'The button is off.',
      );
    } catch {
      setError(isTr ? 'Bağlantı kurulamadı. Tekrar deneyin.' : 'No connection. Try again.');
    } finally {
      setBusy(null);
    }
  };

  const insert = (token: string) => {
    const area = areaRef.current;
    const start = area?.selectionStart ?? message.length;
    const end = area?.selectionEnd ?? message.length;
    const next = `${message.slice(0, start)}${token}${message.slice(end)}`;
    if (next.length > WHATSAPP_MESSAGE_MAX_CHARS) return;
    setMessage(next);
    setNotice('');
    window.requestAnimationFrame(() => {
      areaRef.current?.focus();
      areaRef.current?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  return (
    <PlatformCard
      titleId="wa-review-title"
      title={isTr ? 'Düşük puan verene WhatsApp düğmesi' : 'WhatsApp button after a low rating'}
      description={
        isTr
          ? '1-3 yıldız veren müşteri, puanından sonra size WhatsApp’tan yazabilir. Müşteri dokunmadan mesaj gitmez.'
          : 'A customer who gave 1-3 stars can write to you on WhatsApp. Nothing is sent until they tap.'
      }
      actionsInline
      actions={
        <APSwitch
          size="lg"
          checked={initialEnabled}
          disabled={!hasNumber && !initialEnabled}
          loading={busy === 'switch'}
          onChange={(next) => void save('switch', next, saved)}
          ariaLabel={isTr ? 'WhatsApp düğmesini göster' : 'Show the WhatsApp button'}
        />
      }
    >
      {!hasNumber ? (
        <p className="text-[14px] leading-[1.6] text-[#525252]">
          {isTr ? 'Açmak için önce yukarıya numaranızı kaydedin.' : 'Save your number above to turn it on.'}
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0">
            <label htmlFor="wa-message" className="block text-[14px] font-medium leading-[1.3] text-pn-ink">
              {isTr ? 'Hazır mesaj' : 'Ready message'}
            </label>
            <p id="wa-message-hint" className="mb-2 mt-1.5 text-[13px] leading-[1.45] text-[#737373]">
              {isTr
                ? 'Müşterinin WhatsApp’ında yazılı gelir, göndermeden önce değiştirebilir.'
                : 'It is already typed in the customer’s WhatsApp; they can change it before sending.'}
            </p>
            <textarea
              ref={areaRef}
              id="wa-message"
              aria-describedby="wa-message-hint"
              className="bz-input min-h-[112px] w-full text-[16px] sm:text-[14px]"
              rows={4}
              value={message}
              maxLength={WHATSAPP_MESSAGE_MAX_CHARS}
              onChange={(event) => {
                setMessage(event.target.value);
                setNotice('');
              }}
            />
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[13px] text-[#737373]">{isTr ? 'Ekle:' : 'Insert:'}</span>
              {FIELDS.map((field) => (
                <button
                  key={field.token}
                  type="button"
                  onClick={() => insert(field.token)}
                  className={`inline-flex min-h-[36px] items-center rounded-full bg-pn-canvas px-3 text-[13px] font-medium text-pn-ink transition-colors hover:bg-[#EBEBEB] ${FOCUS_RING}`}
                >
                  {isTr ? field.tr : field.en}
                </button>
              ))}
            </div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => void save('message', initialEnabled, message)}
                disabled={!dirty || busy !== null}
                className={`bz-btn-primary inline-flex min-h-[44px] items-center justify-center gap-2 ${FOCUS_RING}`}
              >
                {busy === 'message' && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
                {isTr ? 'Mesajı kaydet' : 'Save message'}
              </button>
              {(dirty || initialMessage) && (
                <button
                  type="button"
                  onClick={() => {
                    setMessage(dirty ? saved : fallback);
                    setNotice('');
                  }}
                  className={`bz-btn-ghost inline-flex min-h-[44px] items-center justify-center text-[14px] ${FOCUS_RING}`}
                >
                  {dirty ? (isTr ? 'Vazgeç' : 'Discard') : isTr ? 'Hazır metne dön' : 'Use the default text'}
                </button>
              )}
            </div>
          </div>

          {/* What the customer sees: the button, then their WhatsApp. */}
          <figure className="min-w-0 self-start rounded-[20px] bg-pn-canvas p-4">
            <figcaption className="text-[13px] text-[#737373]">{isTr ? 'Müşteride görünen' : 'What the customer sees'}</figcaption>
            <span className="mt-3 flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-white px-4 text-[13px] font-medium text-pn-ink max-sm:bg-[#F6F6F6]">
              <MessageCircle size={15} strokeWidth={2.2} style={{ color: WHATSAPP_BRAND_GREEN }} aria-hidden="true" />
              {isTr ? 'WhatsApp ile iletişime geç' : 'Message us on WhatsApp'}
            </span>
            <p className="mt-3 whitespace-pre-wrap break-words rounded-[16px] rounded-tr-[4px] bg-[#DCF8C6] px-3.5 py-2.5 text-[13px] leading-[1.5] text-[#111110]">
              {preview}
            </p>
          </figure>
        </div>
      )}
      {error && (
        <div className="mt-4">
          <AlertBanner kind="danger" onDismiss={() => setError(null)}>
            {error}
          </AlertBanner>
        </div>
      )}
      {/* Always mounted so the change is announced; takes no space while empty. */}
      <p
        role="status"
        aria-live="polite"
        className="flex items-center gap-2 text-[14px] font-medium text-[#1F6B32] [&:not(:empty)]:mt-4"
      >
        {notice && (
          <>
            <CheckCircle2 size={16} aria-hidden="true" />
            {notice}
          </>
        )}
      </p>
    </PlatformCard>
  );
}

export default WhatsAppReviewCard;
