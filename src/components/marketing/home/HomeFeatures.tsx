import Link from 'next/link';
import { RtSegmented } from '../ritim/interactive';
import { SitePhoto } from '../ritim/blocks';
import type { SiteImageName } from '../ritim/media';

/**
 * Product cards: section head with a segmented control, three panels of four
 * link cards. The picture carries the card; title and one line sit under it
 * on white, so nothing is written over a photo. The lines only state what the
 * product does (§51).
 */
type Card = { title: string; text: string; photo: SiteImageName; href: string };

function cards(locale: 'tr' | 'en'): { reviews: Card[]; manage: Card[]; tools: Card[] } {
  const b = `/${locale}`;
  const tr = locale === 'tr';
  return {
    reviews: [
      {
        title: tr ? 'QR kodları' : 'QR codes',
        text: tr ? 'Masaya özel kod, masa kartı ve çıkartma baskısı, QR raporu.' : 'Codes per table, printed table cards and stickers, a per-code report.',
        photo: 'qr-seti',
        href: `${b}/features/qr-codes`,
      },
      {
        title: tr ? 'Yorum yönetimi' : 'Review management',
        text: tr ? 'Tek gelen kutusu, düşük puanda e-posta ve telefon bildirimi.' : 'One inbox, an e-mail and a phone notification for low ratings.',
        photo: 'yorum-telefon',
        href: `${b}/features/review-management`,
      },
      {
        title: tr ? 'Google yorumları' : 'Google reviews',
        text: tr ? 'Profil sağlığı, puan ve yakındaki işletmelerle karşılaştırma.' : 'Profile health, your rating and a comparison with nearby businesses.',
        photo: 'google-profil',
        href: `${b}/features/google-reviews`,
      },
      {
        title: 'Pulse AI',
        text: tr ? 'Geri bildirime yanıt taslağı yazar, göndermek size kalır.' : 'Drafts a reply to feedback; sending it is up to you.',
        photo: 'pulse-ai-taslak',
        href: `${b}/features/pulse-ai`,
      },
    ],
    manage: [
      {
        title: tr ? 'Analitik' : 'Analytics',
        text: tr ? 'Puan trendi, platform ve saat dağılımı, CSV raporu.' : 'Rating trend, platform and hour breakdowns, CSV export.',
        photo: 'analitik-bloklar',
        href: `${b}/features/analytics-reports`,
      },
      {
        title: tr ? 'Platform bağlantıları' : 'Platform links',
        text: tr ? '10 yorum platformu, her gün kontrol edilen bağlantılar.' : '10 review platforms, links checked every day.',
        photo: 'cok-platform',
        href: `${b}/integrations`,
      },
      {
        title: tr ? 'Çok şubeli işletmeler' : 'Multi-location',
        text: tr ? 'Şubeler tek hesapta; tablo, PDF rapor, şubeye göre yetki.' : 'All locations in one account, with a PDF report and per-location access.',
        photo: 'subeler-maket',
        href: `${b}/features/multi-location`,
      },
      {
        title: tr ? 'Denetim Merkezi' : 'Audit Center',
        text: tr ? 'Hijyen, açılış ve vardiya devri kontrol listeleri.' : 'Checklists for hygiene, opening and shift handover.',
        photo: 'denetim-listesi',
        href: `${b}/features/audit-center`,
      },
    ],
    tools: [
      {
        title: tr ? 'QR Menü' : 'QR Menu',
        text: tr ? 'Hazır menü tasarımı, alerjen etiketleri ve menü analitiği.' : 'A ready-made menu design, allergen labels and menu analytics.',
        photo: 'qr-menu',
        href: `${b}/features/menu`,
      },
      {
        title: tr ? 'Sadakat kartı' : 'Loyalty card',
        text: tr ? 'Damga ya da puan kartı, uygulama indirmeden.' : 'A stamp or points card, no app to install.',
        photo: 'sadakat-karti',
        href: `${b}/features/loyalty`,
      },
      {
        title: tr ? 'Anketler' : 'Surveys',
        text: tr ? 'QR kodla açılan kısa anketler, 8 hazır şablon.' : 'Short surveys opened by QR, 8 ready templates.',
        photo: 'anket-telefon',
        href: `${b}/features/surveys`,
      },
      {
        title: tr ? 'Mesai takibi' : 'Staff hours',
        text: tr ? 'Kapıdaki QR kodla giriş çıkış, vardiya planı, personel paneli.' : 'In and out with the QR code at the door, a shift plan, a staff panel.',
        photo: 'mesai-telefon',
        href: `${b}/features/attendance`,
      },
    ],
  };
}

function Grid({ items, locale }: { items: Card[]; locale: 'tr' | 'en' }) {
  return (
    <ul className="rt-cards">
      {items.map((c) => (
        <li key={c.href}>
          <Link className="rt-card" href={c.href}>
            <span className="rt-card__media">
              <SitePhoto name={c.photo} locale={locale} decorative sizes="(max-width: 767px) 76vw, (max-width: 1279px) 46vw, 296px" />
            </span>
            <div className="rt-card__body">
              <h3 className="rt-card__title">{c.title}</h3>
              <p className="rt-card__text">{c.text}</p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function HomeFeatures({ locale }: { locale: 'tr' | 'en' }) {
  const tr = locale === 'tr';
  const { reviews, manage, tools } = cards(locale);
  return (
    <section id="features" className="rt-section" aria-labelledby="features-title">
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
            { id: 'reviews', label: tr ? 'Yorumlar' : 'Reviews', content: <Grid items={reviews} locale={locale} /> },
            { id: 'manage', label: tr ? 'Yönetim' : 'Management', content: <Grid items={manage} locale={locale} /> },
            { id: 'tools', label: tr ? 'Araçlar' : 'Tools', content: <Grid items={tools} locale={locale} /> },
          ]}
        />
      </div>
    </section>
  );
}
