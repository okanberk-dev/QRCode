'use client';

import { useId, useState } from 'react';
import { GoogleGlyph } from '../ritim/icons';

/**
 * "Try the customer screen" — the page's one interactive moment. The visitor
 * sets the threshold, taps a star and sees exactly what a customer sees on
 * /r (CLAUDE.md §51 D1): at or above the threshold the review page opens;
 * below it the private form comes first and the public review link stays on
 * the same screen. Both outcomes are plain text on the left (server HTML),
 * so the explanation does not depend on the demo. Nothing is sent anywhere.
 */
const COPY = {
  tr: {
    title: 'Müşterinizin gördüğü ekranı deneyin',
    lead: 'QR kodu okutan müşteri uygulama indirmez, üye olmaz. Bir yıldıza dokunun ve ne olduğunu görün.',
    threshold: 'Eşiğiniz',
    stars: (n: number) => `${n} yıldız`,
    highTitle: 'Eşikte ve üzerinde',
    high: 'Seçtiğiniz platformun yorum sayfası açılır. Müşteri yorumunu orada, kendi hesabıyla yazar.',
    lowTitle: 'Eşiğin altında',
    low: 'Müşteri önce size özel geri bildirim yazabilir. Herkese açık yorum bağlantısı aynı ekranda durur; isterse oraya yazar.',
    business: 'Örnek Kafe',
    table: 'Masa 4',
    hello: 'Merhaba!',
    question: 'Bugünkü deneyimini nasıl puanlardın?',
    hint: 'Yıldızlara dokun, görüşün işletmeye iletilir.',
    starLabel: (n: number) => `${n} yıldız ver`,
    group: 'Örnek puan ekranı',
    great: 'Teşekkürler!',
    greatBody: 'Google yorum sayfası açılıyor.',
    google: 'Google’da yorum yaz',
    sorry: 'Üzgünüz. Ne oldu?',
    area: 'Yazdıkların yalnızca işletmeye gider.',
    email: 'E-posta (isteğe bağlı)',
    send: 'Geri bildirimi gönder',
    public: 'Herkese açık yorum yaz',
    sample: 'Örnek ekran. Hiçbir bilgi gönderilmez.',
  },
  en: {
    title: 'Try the screen your customer sees',
    lead: 'A customer who scans the code installs no app and creates no account. Tap a star and see what happens.',
    threshold: 'Your threshold',
    stars: (n: number) => `${n} stars`,
    highTitle: 'At or above it',
    high: 'The review page of the platform you chose opens. The customer writes the review there, with their own account.',
    lowTitle: 'Below it',
    low: 'The customer can write to you privately first. The public review link stays on the same screen, and they can use it instead.',
    business: 'Sample Café',
    table: 'Table 4',
    hello: 'Hello!',
    question: 'How would you rate your visit today?',
    hint: 'Tap the stars; the business sees your answer.',
    starLabel: (n: number) => `Give ${n} ${n === 1 ? 'star' : 'stars'}`,
    group: 'Sample rating screen',
    great: 'Thank you!',
    greatBody: 'The Google review page is opening.',
    google: 'Write a review on Google',
    sorry: 'We’re sorry. What happened?',
    area: 'Only the business reads what you write.',
    email: 'E-mail (optional)',
    send: 'Send feedback',
    public: 'Write a public review',
    sample: 'Sample screen. Nothing is sent.',
  },
} as const;

const STAR = 'M12 2.4l2.95 6.05 6.65.93-4.84 4.66 1.17 6.61L12 17.5l-5.93 3.15 1.17-6.61L2.4 9.38l6.65-.93z';

export default function HomeTryIt({ locale }: { locale: 'tr' | 'en' }) {
  const c = COPY[locale];
  const [threshold, setThreshold] = useState<4 | 5>(5);
  const [rating, setRating] = useState(0);
  const labelId = useId();
  const outcome = rating === 0 ? null : rating >= threshold ? 'high' : 'low';

  return (
    <section id="deneyin" className="rt-section" aria-labelledby="try-title">
      <div className="rt-container">
        <div className="rt-try">
          <div className="rt-try__text">
            <h2 id="try-title" className="rt-t-h1">
              {c.title}
            </h2>
            <p className="rt-t-lead">{c.lead}</p>
            <div className="rt-try__rule">
              <span id={labelId}>{c.threshold}</span>
              <div className="rt-segmented rt-segmented--sm" role="group" aria-labelledby={labelId}>
                {([4, 5] as const).map((n) => (
                  <button key={n} type="button" aria-pressed={threshold === n} onClick={() => setThreshold(n)}>
                    {c.stars(n)}
                  </button>
                ))}
              </div>
            </div>
            <dl className="rt-try__outcomes">
              <div data-on={outcome === 'high'}>
                <dt>{c.highTitle}</dt>
                <dd>{c.high}</dd>
              </div>
              <div data-on={outcome === 'low'}>
                <dt>{c.lowTitle}</dt>
                <dd>{c.low}</dd>
              </div>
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
                    {outcome === 'high' ? (
                      <div key={`h${rating}`} className="rt-phone__result">
                        <h3>{c.great}</h3>
                        <p>{c.greatBody}</p>
                        <span className="rt-phone__cta">
                          <GoogleGlyph />
                          {c.google}
                        </span>
                      </div>
                    ) : null}
                    {outcome === 'low' ? (
                      <div key={`l${rating}`} className="rt-phone__result">
                        <h3>{c.sorry}</h3>
                        <span className="rt-phone__field rt-phone__field--area">{c.area}</span>
                        <span className="rt-phone__field">{c.email}</span>
                        <span className="rt-phone__cta">{c.send}</span>
                        <span className="rt-phone__cta rt-phone__cta--light">
                          <GoogleGlyph />
                          {c.public}
                        </span>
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
