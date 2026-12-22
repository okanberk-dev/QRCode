import Link from 'next/link';
import { SitePhoto } from '../ritim/blocks';

/**
 * Free tools teaser. Only what the free tools do today: a static QR code
 * (PNG download or A5 print-to-PDF, no account) and the Google profile check
 * (rating, review count, six profile basics).
 */

const COPY = {
  tr: {
    title: 'Hesap açmadan başlayın: iki ücretsiz araç',
    lead: 'Web siteniz, menünüz veya Google yorum bağlantınız için statik bir QR kod oluşturun; kartı PNG olarak indirin ya da A5 sayfaya PDF olarak yazdırın. Kod herhangi bir hesaba bağlı değildir ve süresi dolmaz.',
    lead2: 'Profil analizi Google puanınızı, yorum sayınızı ve profilinizdeki altı temel bilginin durumunu gösterir.',
    cta: 'QR kod oluşturucuyu açın',
    cta2: 'Google profilimi analiz et',
  },
  en: {
    title: 'Start without an account: two free tools',
    lead: "Make a static QR code for your website, menu or Google review link, then download the card as a PNG or print it on an A5 page as a PDF. The code isn't tied to any account and never expires.",
    lead2: 'The profile check shows your Google rating, your review count and the state of six basics on your profile.',
    cta: 'Open the QR code generator',
    cta2: 'Check my Google profile',
  },
} as const;

export default function HomeQrTeaser({ locale }: { locale: 'tr' | 'en' }) {
  const copy = COPY[locale];
  return (
    <section id="qr-generator" className="rt-section" aria-labelledby="qr-teaser-title">
      <div className="rt-container">
        <div className="rt-banner">
          <div className="rt-banner__text">
            <h2 id="qr-teaser-title" className="rt-t-h2">
              {copy.title}
            </h2>
            <p className="rt-t-muted">{copy.lead}</p>
            <p className="rt-t-muted">{copy.lead2}</p>
            <div className="rt-btn-group">
              <Link className="rt-btn rt-btn--primary" href={`/${locale}/solutions/qr-generator`}>
                {copy.cta}
              </Link>
              <Link className="rt-btn rt-btn--outline" href={`/${locale}/solutions/google-profile-check`}>
                {copy.cta2}
              </Link>
            </div>
          </div>
          <div className="rt-banner__img">
            <SitePhoto name="qr-seti" locale={locale} sizes="(max-width: 1023px) 100vw, 640px" />
          </div>
        </div>
      </div>
    </section>
  );
}
