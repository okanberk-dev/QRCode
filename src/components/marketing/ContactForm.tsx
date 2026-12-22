'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, Loader2 } from 'lucide-react';
import { getRecaptchaToken } from '@/lib/recaptcha-client';
import RecaptchaNotice from '@/components/RecaptchaNotice';
import { SUPPORT_EMAIL, SUPPORT_HOURS } from '@/lib/company-constants';

/**
 * Only the strings the form needs — the page passes these instead of the
 * whole translations object, which would otherwise be serialized into the
 * page payload.
 */
export interface ContactFormCopy {
  name: string;
  email: string;
  business: string;
  phone: string;
  message: string;
  submit: string;
  successTitle: string;
  successDesc: string;
  successAgain: string;
  emailPlaceholder: string;
  messagePlaceholder: string;
}

interface ContactFormProps {
  copy: ContactFormCopy;
  locale: 'tr' | 'en';
}

// Must stay in sync with /api/contact — a submit under this dwell time is bot-like.
const MIN_FILL_MS = 2500;

const linkClass = 'rt-link';

export default function ContactForm({ copy, locale }: ContactFormProps) {
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const successRef = useRef<HTMLHeadingElement>(null);
  const renderedAtRef = useRef<number>(Date.now());
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const [franchise, setFranchise] = useState(false);
  const isTr = locale !== 'en';

  // "Görüşme planlayın" on the Franchise plan opens /contact?konu=franchise
  // (FRANCHISE_CONTACT_PATH): prefill a meeting request. Read after mount so
  // the page stays static (CLAUDE.md §35.12.3).
  useEffect(() => {
    let topic: string | null = null;
    try {
      topic = new URLSearchParams(window.location.search).get('konu');
    } catch {
      topic = null;
    }
    if (topic !== 'franchise') return;
    setFranchise(true);
    const box = messageRef.current;
    if (box && !box.value) {
      box.value = isTr
        ? 'Franchise paketi için görüşme planlamak istiyorum.\nŞube sayısı: \nŞehirler: \nGörüşme için uygun zaman: '
        : 'I would like to book a meeting about the Franchise plan.\nNumber of branches: \nCities: \nA good time to talk: ';
    }
  }, [isTr]);

  // Move focus to the confirmation so keyboard and screen-reader users hear it.
  useEffect(() => {
    if (!sent || !successRef.current) return;
    successRef.current.focus({ preventScroll: true });
    successRef.current.scrollIntoView({ block: 'center' });
  }, [sent]);

  const messageForStatus = (status: number) => {
    if (status === 429) {
      return isTr
        ? 'Kısa sürede çok fazla mesaj gönderildi. Lütfen birkaç dakika sonra tekrar deneyin.'
        : 'Too many messages in a short time. Please try again in a few minutes.';
    }
    if (status === 400) {
      return isTr
        ? 'Lütfen adınızı, geçerli bir e-posta adresini ve mesajınızı yazın; onay kutusunu işaretleyin.'
        : 'Please enter your name, a valid e-mail address and your message, and tick the consent box.';
    }
    return isTr
      ? `Mesajınız gönderilemedi. Lütfen tekrar deneyin ya da ${SUPPORT_EMAIL} adresine yazın.`
      : `Your message could not be sent. Please try again or write to ${SUPPORT_EMAIL}.`;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const formData = new FormData(e.currentTarget);
    const honeypot = (formData.get('website') as string) || '';
    const elapsed = Date.now() - renderedAtRef.current;

    if (honeypot.trim() !== '' || elapsed < MIN_FILL_MS) {
      setSent(true);
      setLoading(false);
      formRef.current?.reset();
      return;
    }

    const data = {
      name: formData.get('name'),
      email: formData.get('email'),
      phone: formData.get('phone'),
      business: formData.get('business'),
      message: formData.get('message'),
      kvkk: formData.get('kvkk') === 'on',
      marketing: formData.get('marketing') === 'on',
      website: honeypot,
      renderedAt: renderedAtRef.current,
      // Stage 31b §38.108 — the server logs the consent against the
      // locale-bound legal document snapshot.
      locale,
    };

    try {
      const recaptchaToken = await getRecaptchaToken('contact_submit');
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, recaptchaToken }),
      });
      if (res.ok) {
        setSent(true);
        formRef.current?.reset();
      } else {
        setError(messageForStatus(res.status));
      }
    } catch {
      setError(
        isTr
          ? `Bağlantı kurulamadı. Lütfen tekrar deneyin ya da ${SUPPORT_EMAIL} adresine yazın.`
          : `We couldn't connect. Please try again or write to ${SUPPORT_EMAIL}.`,
      );
    } finally {
      setLoading(false);
    }
  };

  const optional = <span className="font-normal text-[var(--rt-ink-500)]">{isTr ? ' (isteğe bağlı)' : ' (optional)'}</span>;

  if (sent) {
    return (
      <div role="status" className="grid justify-items-start gap-4 py-10">
        <h3 ref={successRef} tabIndex={-1} className="rt-t-h2 outline-none">
          {copy.successTitle}
        </h3>
        <p className="rt-t-lead">{copy.successDesc}</p>
        <p className="rt-t-muted">{isTr ? SUPPORT_HOURS.tr : SUPPORT_HOURS.en}</p>
        <button type="button" onClick={() => setSent(false)} className="rt-btn rt-btn--outline mt-2">
          {copy.successAgain}
        </button>
      </div>
    );
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="grid gap-6">
      {franchise ? (
        <p className="rt-answer__note">
          {isTr
            ? 'Franchise görüşme talebi: şube sayınızı ve size uygun zamanı yazın; fiyatı ve kurulumu görüşmede birlikte planlayalım.'
            : 'Franchise meeting request: tell us how many branches you have and when suits you; we will plan the price and setup together.'}
        </p>
      ) : null}
      {/* Honeypot — invisible to people, filled in by naive bots. */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: '-9999px',
          width: '1px',
          height: '1px',
          overflow: 'hidden',
          opacity: 0,
          pointerEvents: 'none',
        }}
      >
        <label htmlFor="contact-website">Website</label>
        <input id="contact-website" name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>

      <div className="grid gap-6 sm:grid-cols-2 sm:gap-4">
        <div className="rt-field">
          <label htmlFor="contact-name">{copy.name}</label>
          <input
            required
            name="name"
            type="text"
            id="contact-name"
            autoComplete="name"
            autoCapitalize="words"
            enterKeyHint="next"
            maxLength={200}
            className="rt-input"
          />
        </div>
        <div className="rt-field">
          <label htmlFor="contact-email">{copy.email}</label>
          <input
            required
            name="email"
            type="email"
            id="contact-email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="next"
            maxLength={200}
            className="rt-input"
            placeholder={copy.emailPlaceholder}
          />
        </div>
        <div className="rt-field">
          <label htmlFor="contact-business">
            {copy.business}
            {optional}
          </label>
          <input
            type="text"
            name="business"
            id="contact-business"
            autoComplete="organization"
            enterKeyHint="next"
            maxLength={200}
            className="rt-input"
          />
        </div>
        <div className="rt-field">
          <label htmlFor="contact-phone">
            {copy.phone}
            {optional}
          </label>
          <input
            type="tel"
            name="phone"
            id="contact-phone"
            autoComplete="tel"
            inputMode="tel"
            enterKeyHint="next"
            maxLength={60}
            className="rt-input"
            placeholder="+90 5XX XXX XX XX"
          />
        </div>
      </div>

      <div className="rt-field">
        <label htmlFor="contact-message">{copy.message}</label>
        <textarea
          required
          ref={messageRef}
          name="message"
          rows={franchise ? 6 : 5}
          id="contact-message"
          maxLength={4000}
          className="rt-input"
          placeholder={copy.messagePlaceholder}
        />
      </div>

      <div className="grid gap-4">
        {/* Required KVKK acknowledgement — unchecked by default; the links
            inside the label open the documents without toggling the box. */}
        <div className="rt-check">
          <input id="contact-kvkk" type="checkbox" name="kvkk" required />
          <label htmlFor="contact-kvkk">
            {isTr ? (
              <>
                <Link href="/tr/kvkk" target="_blank" rel="noopener noreferrer" className={linkClass}>
                  KVKK Aydınlatma Metni
                </Link>
                &apos;ni ve{' '}
                <Link href="/tr/gizlilik" target="_blank" rel="noopener noreferrer" className={linkClass}>
                  Gizlilik Politikası
                </Link>
                &apos;nı okudum; kişisel verilerimin bu metinlerde açıklandığı şekilde işlenmesini kabul ediyorum.
              </>
            ) : (
              <>
                I have read the{' '}
                <Link href="/en/privacy" target="_blank" rel="noopener noreferrer" className={linkClass}>
                  Privacy Policy
                </Link>{' '}
                and agree to my personal data being processed as described there.
              </>
            )}
          </label>
        </div>

        <div className="rt-check">
          <input type="checkbox" name="marketing" id="contact-marketing" />
          <label htmlFor="contact-marketing">
            {isTr ? (
              <>
                Kampanya, duyuru ve yenilikler hakkında{' '}
                <Link href="/tr/ticari-ileti" target="_blank" rel="noopener noreferrer" className={linkClass}>
                  ticari elektronik ileti
                </Link>{' '}
                almayı kabul ediyorum (isteğe bağlı).
              </>
            ) : (
              <>
                I agree to receive{' '}
                <Link href="/en/ticari-ileti" target="_blank" rel="noopener noreferrer" className={linkClass}>
                  commercial electronic messages
                </Link>{' '}
                about offers, announcements and product updates (optional).
              </>
            )}
          </label>
        </div>
      </div>

      {error ? (
        <p role="alert" className="rt-error">
          <AlertCircle size={16} aria-hidden="true" />
          {error}
        </p>
      ) : null}

      <button type="submit" id="contact-submit-btn" disabled={loading} aria-busy={loading} className="rt-btn rt-btn--primary rt-btn--block">
        {loading ? <Loader2 className="animate-spin" size={18} strokeWidth={2} aria-hidden="true" /> : null}
        {copy.submit}
      </button>

      <RecaptchaNotice locale={locale} className="text-center" />
    </form>
  );
}
