import Image from 'next/image';
import Link from 'next/link';
import { RtSegmented } from '../ritim/interactive';
import { img } from '../ritim/media';

/**
 * Product cards ("Ritim" `.rt-product-grid`): section head with a segmented
 * control on the right, three panels of four 296×414 photo cards with the
 * brand gradient and a white centred title. Every card links to its feature
 * page; the one-line texts only state what the product does (§51).
 */
type Card = { title: string; text: string; img: string; href: string };

function cards(locale: 'tr' | 'en'): { reviews: Card[]; manage: Card[]; tools: Card[] } {
  const b = `/${locale}`;
  const tr = locale === 'tr';
  return {
    reviews: [
      {
        title: tr ? 'QR kodları' : 'QR codes',
        text: tr ? 'Masaya özel kod, masa kartı ve çıkartma baskısı, QR raporu.' : 'Codes per table, printed table cards and stickers, a per-code report.',
        img: img('qr-telefon'),
        href: `${b}/features/qr-codes`,
      },
      {
        title: tr ? 'Yorum yönetimi' : 'Review management',
        text: tr ? 'Tek gelen kutusu, düşük puanda e-posta ve telefon bildirimi.' : 'One inbox, an e-mail and a phone notification for low ratings.',
        img: img('restoran-masalar'),
        href: `${b}/features/review-management`,
      },
      {
        title: tr ? 'Google yorumları' : 'Google reviews',
        text: tr ? 'Profil sağlığı, puan ve yakındaki işletmelerle karşılaştırma.' : 'Profile health, your rating and a comparison with nearby businesses.',
        img: img('musteri-telefon'),
        href: `${b}/features/google-reviews`,
      },
      {
        title: 'Pulse AI',
        text: tr ? 'Siz onaylayınca gönderilen yanıt taslakları.' : 'Reply drafts sent only after you approve.',
        img: img('ai-panel'),
        href: `${b}/features/pulse-ai`,
      },
    ],
    manage: [
      {
        title: tr ? 'Analitik' : 'Analytics',
        text: tr ? 'Puan trendi, platform ve saat dağılımı, CSV raporu.' : 'Rating trend, platform and hour breakdowns, CSV export.',
        img: img('entegrasyon'),
        href: `${b}/features/analytics-reports`,
      },
      {
        title: tr ? 'Platform bağlantıları' : 'Platform links',
        text: tr ? '10 yorum platformu, her gün kontrol edilen bağlantılar.' : '10 review platforms, links checked every day.',
        img: img('misafirler'),
        href: `${b}/integrations`,
      },
      {
        title: tr ? 'Çok şubeli işletmeler' : 'Multi-location',
        text: tr ? 'Şubeler tek hesapta; tablo, PDF rapor, şubeye göre yetki.' : 'All locations in one account, with a PDF report and per-location access.',
        img: img('restoran-aydinlik'),
        href: `${b}/features/multi-location`,
      },
      {
        title: tr ? 'Denetim Merkezi' : 'Audit Center',
        text: tr ? 'Hijyen, açılış ve vardiya devri kontrol listeleri.' : 'Checklists for hygiene, opening and shift handover.',
        img: img('mutfak-ekip'),
        href: `${b}/features/audit-center`,
      },
    ],
    tools: [
      {
        title: tr ? 'QR Menü' : 'QR Menu',
        text: tr ? 'Hazır menü tasarımı, alerjen etiketleri ve menü analitiği.' : 'A ready-made menu design, allergen labels and menu analytics.',
        img: img('menu-telefon'),
        href: `${b}/features/menu`,
      },
      {
        title: tr ? 'Anketler' : 'Surveys',
        text: tr ? 'QR kodla açılan kısa anketler, 8 hazır şablon.' : 'Short surveys opened by QR, 8 ready templates.',
        img: img('kafe-ic'),
        href: `${b}/features/surveys`,
      },
      {
        title: tr ? 'Sadakat kartı' : 'Loyalty card',
        text: tr ? 'Damga ya da puan kartı, uygulama indirmeden.' : 'A stamp or points card, no app to install.',
        img: img('kahve'),
        href: `${b}/features/loyalty`,
      },
      {
        title: tr ? 'Ücretsiz QR oluşturucu' : 'Free QR generator',
        text: tr ? 'Hesap açmadan statik QR kod; PNG ve A5 PDF.' : 'A static QR code without an account; PNG and A5 PDF.',
        img: img('kafe-sayac'),
        href: `${b}/solutions/qr-generator`,
      },
    ],
  };
}

function Grid({ items }: { items: Card[] }) {
  return (
    <div className="rt-product-grid">
      {items.map((c) => (
        <Link key={c.title} className="rt-product-card" href={c.href}>
          <Image src={c.img} alt="" fill sizes="(max-width: 767px) 100vw, (max-width: 1279px) 50vw, 296px" />
          <span className="rt-product-card__arrow" aria-hidden="true" />
          <div className="rt-product-card__body">
            <h3 className="rt-product-card__title">{c.title}</h3>
            <p className="rt-product-card__text">{c.text}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}

export default function HomeFeatures({ locale }: { locale: 'tr' | 'en' }) {
  const tr = locale === 'tr';
  const { reviews, manage, tools } = cards(locale);
  return (
    <section id="features" className="rt-section rt-reveal" aria-labelledby="features-title">
      <div className="rt-container">
        <RtSegmented
          label={tr ? 'Ürün grupları' : 'Product groups'}
          head={
            <div className="rt-section-head__text">
              <h2 id="features-title" className="rt-t-h1">
                {tr ? 'Geri bildirimi toplayın, yanıtlayın ve izleyin' : 'Collect, answer and track feedback'}
              </h2>
              <p className="rt-t-lead">
                {tr
                  ? 'QR kodlarınızdan gelen her geri bildirim panelinize düşer. Yanıtlar, takip eder ve işi ekibinizle paylaşırsınız.'
                  : 'Every piece of feedback from your QR codes lands in your panel. Reply, follow up and share the work with your team.'}
              </p>
            </div>
          }
          tabs={[
            { id: 'reviews', label: tr ? 'Yorumlar' : 'Reviews', content: <Grid items={reviews} /> },
            { id: 'manage', label: tr ? 'Yönetim' : 'Management', content: <Grid items={manage} /> },
            { id: 'tools', label: tr ? 'Araçlar' : 'Tools', content: <Grid items={tools} /> },
          ]}
        />
      </div>
    </section>
  );
}
