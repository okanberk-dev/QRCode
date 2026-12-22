'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Loader2, X } from 'lucide-react';
import { getRecaptchaToken } from '@/lib/recaptcha-client';
import { SUPPORT_HOURS } from '@/lib/company-constants';

/** A form sent faster than this was not filled in by a person. */
const MIN_FILL_MS = 2500;

const COPY = {
  tr: {
    title: 'Bize yazın',
    close: 'Kapat',
    topics: 'Hazır sorular',
    quick: [
      { label: 'Demo talebi', text: 'Buaze için bir demo görüşmesi rica ediyorum.' },
      { label: 'Fiyatlandırma', text: 'Fiyatlandırma hakkında bilgi alabilir miyim?' },
      { label: 'Google yorum bağlantısı', text: 'Google yorum bağlantısı nasıl çalışıyor?' },
    ],
    name: 'Adınız',
    email: 'E-posta adresiniz',
    message: 'Mesajınız',
    submit: 'Gönder',
    sending: 'Gönderiliyor',
    missing: 'Ad, e-posta ve mesaj alanlarını doldurup KVKK kutusunu işaretleyin.',
    failed: 'Mesajınız gönderilemedi. Lütfen tekrar deneyin.',
    offline: 'Bağlantı kurulamadı. İnternetinizi kontrol edip tekrar deneyin.',
    doneTitle: 'Mesajınız bize ulaştı',
    doneBody: 'Yazdığınız e-posta adresine yanıt vereceğiz.',
  },
  en: {
    title: 'Write to us',
    close: 'Close',
    topics: 'Suggested questions',
    quick: [
      { label: 'Request a demo', text: 'I would like to book a demo of Buaze.' },
      { label: 'Pricing', text: 'Could you share information about pricing?' },
      { label: 'Google review link', text: 'How does the Google review link work?' },
    ],
    name: 'Your name',
    email: 'Your e-mail address',
    message: 'Your message',
    submit: 'Send',
    sending: 'Sending',
    missing: 'Fill in your name, e-mail and message, and tick the privacy box.',
    failed: 'Your message could not be sent. Please try again.',
    offline: 'No connection. Check your internet and try again.',
    doneTitle: 'We received your message',
    doneBody: 'We will reply to the e-mail address you entered.',
  },
} as const;

const FIELD =
  'min-h-[50px] w-full rounded-[16px] border border-[#D4D4D4] bg-white px-4 py-3 text-[16px] text-[#0A0A0A] outline-none transition-[border-color,box-shadow] focus:border-[#0A0A0A] focus:shadow-[0_0_0_3px_#C6F24E]';

export default function ContactFloatForm({
  locale,
  open,
  since,
  onClose,
}: {
  locale: 'tr' | 'en';
  open: boolean;
  /** When the button appeared; a form sent moments after that was not typed by a person. */
  since: number;
  onClose: () => void;
}) {
  const copy = COPY[locale];
  const isTr = locale === 'tr';
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [kvkk, setKvkk] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const firstField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => firstField.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // After a sent message the next one starts empty.
  useEffect(() => {
    if (open || !sent) return;
    setSent(false);
    setMessage('');
    setError('');
  }, [open, sent]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    if (!name.trim() || !email.trim() || !message.trim() || !kvkk) {
      setError(copy.missing);
      return;
    }
    // Same bot check as /contact: a filled trap field or an instant submit is
    // answered with the normal confirmation and nothing is sent.
    if (honeypot.trim() !== '' || Date.now() - since < MIN_FILL_MS) {
      setSent(true);
      return;
    }
    setLoading(true);
    try {
      const recaptchaToken = await getRecaptchaToken('contact_submit');
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          message: message.trim(),
          kvkk: true,
          marketing: false,
          website: honeypot,
          renderedAt: since,
          recaptchaToken,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) setSent(true);
      else setError(data.error || copy.failed);
    } catch {
      setError(copy.offline);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="cf-title"
      hidden={!open}
      className="bz-fade-in fixed bottom-0 left-3 right-3 z-50 mb-[calc(12px+env(safe-area-inset-bottom,0px))] flex max-h-[calc(100dvh-96px)] flex-col overflow-hidden rounded-[28px] bg-white shadow-[0_24px_70px_-20px_rgba(10,10,10,0.4)] ring-1 ring-[#0A0A0A]/10 sm:bottom-6 sm:left-auto sm:right-6 sm:mb-0 sm:w-[400px]"
    >
      <div className="flex items-start justify-between gap-4 pl-6 pr-3 pt-5">
        <div>
          <h2 id="cf-title" className="text-[24px] font-medium leading-[1.2] tracking-[-0.02em] text-[#0A0A0A]">
            {sent ? copy.doneTitle : copy.title}
          </h2>
          <p className="mt-1.5 text-[15px] leading-[1.5] text-[#525252]">{sent ? copy.doneBody : SUPPORT_HOURS[locale]}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={copy.close}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#0A0A0A] transition-colors hover:bg-[#F5F5F3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]"
        >
          <X size={20} aria-hidden />
        </button>
      </div>

      {sent ? (
        <div className="px-6 pb-6 pt-5" role="status">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[48px] items-center rounded-full bg-[#0A0A0A] px-6 text-[16px] font-semibold text-white transition-colors hover:bg-[#1A1A1A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2"
          >
            {copy.close}
          </button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-6 pt-5">
          {/* Trap for bots: people never see or reach it. */}
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            aria-hidden="true"
            className="hidden"
          />

          <div role="group" aria-label={copy.topics} className="flex flex-wrap gap-2">
            {copy.quick.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => setMessage(item.text)}
                className="min-h-[40px] rounded-full bg-[#F5F5F3] px-4 text-[15px] text-[#0A0A0A] transition-colors hover:bg-[#EAF9B8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]"
              >
                {item.label}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="cf-name" className="mb-1.5 block text-[15px] text-[#0A0A0A]">
              {copy.name}
            </label>
            <input
              ref={firstField}
              id="cf-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={120}
              autoComplete="name"
              autoCapitalize="words"
              enterKeyHint="next"
              className={FIELD}
            />
          </div>

          <div>
            <label htmlFor="cf-email" className="mb-1.5 block text-[15px] text-[#0A0A0A]">
              {copy.email}
            </label>
            <input
              id="cf-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              maxLength={200}
              autoComplete="email"
              inputMode="email"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
              className={FIELD}
            />
          </div>

          <div>
            <label htmlFor="cf-message" className="mb-1.5 block text-[15px] text-[#0A0A0A]">
              {copy.message}
            </label>
            <textarea
              id="cf-message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
              maxLength={1500}
              rows={3}
              className={`${FIELD} resize-none`}
            />
          </div>

          <label className="flex items-start gap-3 text-[14px] leading-[1.5] text-[#525252]">
            <input
              type="checkbox"
              checked={kvkk}
              onChange={(e) => setKvkk(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[#0A0A0A]"
              required
            />
            <span>
              {isTr ? (
                <>
                  <Link href="/tr/kvkk" target="_blank" className="text-[#0A0A0A] underline underline-offset-2">
                    KVKK Aydınlatma Metni
                  </Link>
                  {`'ni okudum, kişisel verilerimin işlenmesine onay veriyorum.`}
                </>
              ) : (
                <>
                  I have read the{' '}
                  <Link href="/en/privacy" target="_blank" className="text-[#0A0A0A] underline underline-offset-2">
                    privacy notice
                  </Link>{' '}
                  and consent to processing of my personal data.
                </>
              )}
            </span>
          </label>

          {error ? (
            <p role="alert" className="rounded-[14px] bg-[#FEF2F2] px-4 py-3 text-[14px] leading-[1.5] text-[#991B1B]">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#C6F24E] px-6 text-[16px] font-semibold text-[#0A0A0A] transition-colors hover:bg-[#A8D62E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
          >
            {loading ? <Loader2 size={18} className="animate-spin" aria-hidden /> : null}
            {loading ? copy.sending : copy.submit}
          </button>
        </form>
      )}
    </div>
  );
}
