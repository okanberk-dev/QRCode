import Image from 'next/image';
import Link from 'next/link';
import { img } from '../ritim/media';

/**
 * Free tools teaser — the homepage's second (and last) dark block, as a
 * contained card on a light section. Only what the free tools do today: a
 * static QR code (PNG download or A5 print-to-PDF, no account) and the
 * Google profile check (rating, review count, six profile basics). The
 * photo on the right is decorative (empty alt).
 */

const COPY = {
  tr: {
    eyebrow: 'Ücretsiz araçlar',
    title: 'Hesap açmadan QR kod oluşturun, Google profilinizi analiz edin',
    lead: 'Web siteniz, menünüz veya Google yorum bağlantınız için statik bir QR kod oluşturun; kartı PNG olarak indirin ya da A5 sayfaya PDF olarak yazdırın. Kod herhangi bir hesaba bağlı değildir ve süresi dolmaz.',
    lead2: 'Profil analizi Google puanınızı, yorum sayınızı ve profilinizdeki altı temel bilginin durumunu gösterir.',
    cta: 'QR kod oluşturucuyu açın',
    cta2: 'Google profilimi analiz et',
  },
  en: {
    eyebrow: 'Free tools',
    title: 'Create a QR code and check your Google profile, no account needed',
    lead: "Make a static QR code for your website, menu or Google review link, then download the card as a PNG or print it on an A5 page as a PDF. The code isn't tied to any account and never expires.",
    lead2: 'The profile check shows your Google rating, your review count and the state of six basics on your profile.',
    cta: 'Open the QR code generator',
    cta2: 'Check my Google profile',
  },
} as const;

export default function HomeQrTeaser({ locale }: { locale: 'tr' | 'en' }) {
  const copy = COPY[locale];
  return (
    <section id="qr-generator" className="rt-section rt-reveal" aria-labelledby="qr-teaser-title">
      <div className="rt-container">
        <div className="rt-banner">
          <div className="rt-banner__text">
            <span className="rt-badge">{copy.eyebrow}</span>
            <h2 id="qr-teaser-title" className="rt-t-h3">
              {copy.title}
            </h2>
            <p className="rt-t-muted">{copy.lead}</p>
            <p className="rt-t-muted">{copy.lead2}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <Link className="rt-btn rt-btn--primary" href={`/${locale}/solutions/qr-generator`}>
                {copy.cta}
              </Link>
              <Link className="rt-btn rt-btn--outline" href={`/${locale}/solutions/google-profile-check`}>
                {copy.cta2}
              </Link>
            </div>
          </div>
          <div className="rt-banner__img" style={{ position: 'relative', minHeight: 220 }}>
            <Image src={img('qr-telefon')} alt="" fill sizes="(max-width: 1023px) 100vw, 360px" />
          </div>
        </div>
      </div>
    </section>
  );
}
