'use client';

import { useState } from 'react';
import { GoogleGlyph } from '../ritim/icons';

/**
 * "Try the customer screen" — the page's one interactive moment. The visitor
 * taps a star and sees what a customer sees on /r (CLAUDE.md §51 D1): the
 * same screen at every rating, a review button and a private note. Both are
 * plain text on the left (server HTML), so the explanation does not depend
 * on the demo. Nothing is sent anywhere.
 */
const COPY = {
  tr: {
    title: 'Müşterinizin gördüğü ekranı deneyin',
    lead: 'QR kodu okutan müşteri uygulama indirmez, üye olmaz. Bir yıldıza dokunun, sonra başka bir puan deneyin: ekran değişmez.',
    choices: [
      ['Yorum düğmesi', 'Seçtiğiniz platformun yorum sayfasını açar. Müşteri yorumunu orada, kendi hesabıyla yazar.'],
      ['Size özel not', 'Yalnız size gelir ve panelinize düşer. Müşteri e-postasını bıraktıysa yanıtlarsınız.'],
    ],
    business: 'Örnek Kafe',
    table: 'Masa 4',
    hello: 'Merhaba!',
    question: 'Bugünkü deneyimini nasıl puanlardın?',
    hint: 'Yıldızlara dokun, görüşün işletmeye iletilir.',
    starLabel: (n: number) => `${n} yıldız ver`,
    group: 'Örnek puan ekranı',
    more: 'Teşekkürler. Deneyimini anlatmak ister misin?',
    google: 'Google’da yorum yaz',
    note: 'İşletmeye özel not',
    area: 'Ne iyiydi, ne daha iyi olabilirdi?',
    send: 'Notu gönder',
    sample: 'Örnek ekran. Hiçbir bilgi gönderilmez.',
  },
  en: {
    title: 'Try the screen your customer sees',
    lead: 'A customer who scans the code installs no app and creates no account. Tap a star, then try another rating: the screen stays the same.',
    choices: [
      ['Review button', 'Opens the review page of the platform you chose. The customer writes the review there, with their own account.'],
      ['A private note to you', 'It comes only to you and lands in your panel. If the customer left an e-mail address, you can reply.'],
    ],
    business: 'Sample Café',
    table: 'Table 4',
    hello: 'Hello!',
    question: 'How would you rate your visit today?',
    hint: 'Tap the stars; the business sees your answer.',
    starLabel: (n: number) => `Give ${n} ${n === 1 ? 'star' : 'stars'}`,
    group: 'Sample rating screen',
    more: 'Thank you. Would you like to tell us more?',
    google: 'Write a review on Google',
    note: 'A private note to the business',
    area: 'What was good, what could be better?',
    send: 'Send the note',
    sample: 'Sample screen. Nothing is sent.',
  },
} as const;

const STAR = 'M12 2.4l2.95 6.05 6.65.93-4.84 4.66 1.17 6.61L12 17.5l-5.93 3.15 1.17-6.61L2.4 9.38l6.65-.93z';

export default function HomeTryIt({ locale }: { locale: 'tr' | 'en' }) {
  const c = COPY[locale];
  const [rating, setRating] = useState(0);

  return (
    <section id="deneyin" className="rt-section" aria-labelledby="try-title">
      <div className="rt-container">
        <div className="rt-try">
          <div className="rt-try__text">
            <h2 id="try-title" className="rt-t-h1">
              {c.title}
            </h2>
            <p className="rt-t-lead">{c.lead}</p>
            <dl className="rt-try__outcomes">
              {c.choices.map(([title, body]) => (
                <div key={title} data-on={rating > 0}>
                  <dt>{title}</dt>
                  <dd>{body}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div>
            <div className="rt-phone" role="group" aria-label={c.group}>
              <div className="rt-phone__screen">
                <div className="rt-phone__bar" aria-hidden="true">
                  <span>13:42</span>
                  <span>5G</span>
                </div>
                <div className="rt-phone__biz">
                  <span className="rt-phone__mono" aria-hidden="true">
                    {c.business.charAt(0)}
                  </span>
                  <span>
                    {c.business}
                    <small>{c.table}</small>
                  </span>
                </div>
                <div className="rt-phone__sheet">
                  <p>{c.hello}</p>
                  <h3>{c.question}</h3>
                  <p style={{ marginTop: 8 }}>{c.hint}</p>
                  <div className="rt-stars">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" aria-label={c.starLabel(n)} aria-pressed={rating === n} data-on={n <= rating} onClick={() => setRating(n)}>
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d={STAR} fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                        </svg>
                      </button>
                    ))}
                  </div>
                  <div aria-live="polite">
                    {rating > 0 ? (
                      <div className="rt-phone__result">
                        <h3>{c.more}</h3>
                        <span className="rt-phone__cta">
                          <GoogleGlyph />
                          {c.google}
                        </span>
                        <p>
                          <strong>{c.note}</strong>
                        </p>
                        <span className="rt-phone__field rt-phone__field--area">{c.area}</span>
                        <span className="rt-phone__cta rt-phone__cta--light">{c.send}</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
            <p className="rt-note" style={{ textAlign: 'center', marginTop: 18 }}>
              {c.sample}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
