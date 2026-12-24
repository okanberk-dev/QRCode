import Link from 'next/link';
import { RtSegmented } from '../ritim/interactive';
import { ProductScene } from '@/components/product-scenes/ProductScene';
import type { BlogFigureKey } from '@/lib/blog-figures';

/**
 * "Yorumların ötesinde" — a tabbed tour of the tools beyond reviews: loyalty
 * card (CLAUDE.md §60), QR menu (§12), surveys, staff hours (§68) and the
 * Audit Center. Each
 * tab pairs a short description with an animated sample screen of the real
 * panel (src/components/product-scenes; generic sample data, labelled).
 * Numbers are only ones the product guarantees (12 badges, 5 / 6 question
 * types, 8 templates, up to 30 questions, 3 scoring modes).
 */

type Tool = {
  id: string;
  tab: string;
  name: string;
  body: string;
  points: readonly string[];
  link: string;
  href: string;
  figure: BlogFigureKey;
};

const COPY = {
  tr: {
    title: 'Sadakat kartı, menü, anket ve mesai takibi de aynı panelde',
    lead: 'Düzenli gelenleri dijital damga ya da puan kartıyla ödüllendirin, menünüzü QR koda taşıyın, müşterilerinize puandan fazlasını sorun, ekibinizin giriş çıkışını ve kontrol listelerini telefondan izleyin.',
    tabsLabel: 'Araçlar',
    all: 'Tüm özellikler',
  },
  en: {
    title: 'Loyalty card, menu, surveys and staff hours live there too',
    lead: "Reward your regulars with a digital stamp or points card, put your menu behind a QR code, ask customers more than a rating, and follow your team's hours and checklists from a phone.",
    tabsLabel: 'Tools',
    all: 'All features',
  },
} as const;

function tools(locale: 'tr' | 'en'): Tool[] {
  const b = `/${locale}`;
  if (locale === 'tr') {
    return [
      {
        id: 'loyalty',
        tab: 'Sadakat kartı',
        name: 'Sadakat kartı',
        body: 'Kafe, restoran, berber ve salonlar için dijital damga ya da puan kartı. Müşteri kasadaki QR ya da NFC etiketiyle kartını telefonunda açar, uygulama indirmez; siz kartını kendi telefonunuzun kamerasıyla okutup damga eklersiniz.',
        points: [
          'Damga ya da puan; seviyeler ve doğum günü hediyesi',
          'Damga müşterinin telefonundaki karta anında düşer',
          'Şubelerde tek kart; yorumla bağlantısı yoktur',
        ],
        link: 'Sadakat kartını inceleyin',
        href: `${b}/features/loyalty`,
        figure: 'loyalty-card',
      },
      {
        id: 'menu',
        tab: 'QR menü',
        name: 'QR menü',
        body: 'Elinizdeki menünün fotoğrafını yükleyin, ürünler ve fiyatlar listeye yazılsın; kontrol edip onaylayın. Hazır menü tasarımını renginize göre ayarlayın; müşteri QR kodu okutunca menü telefonunda açılır. Biten ürünü servis görünümünde tek dokunuşla “Tükendi” yaparsınız.',
        points: [
          'Fotoğraftan ya da PDF’ten kurulum, yazmadan',
          'Hazır tasarım; kendi renginiz, logonuz ve kapak görseliniz',
          'Her ürüne açıklama ve alerjen etiketi ekleyin',
          'Menü analitiği: hangi ürün görüntülendi, hangisi açıldı',
        ],
        link: 'QR menüyü inceleyin',
        href: `${b}/features/menu`,
        figure: 'qr-menu',
      },
      {
        id: 'surveys',
        tab: 'Anketler',
        name: 'Anketler',
        body: 'QR kodla açılan kısa anketler hazırlayın: yıldız, 0–10 tavsiye sorusu, kısa ve uzun metin, çoktan seçmeli sorular. Her soru telefonda kendi ekranında açılır.',
        points: [
          '5 soru tipi, anket başına en fazla 30 soru',
          '8 hazır şablon ve tavsiye skoru',
          'Sonuçlar panelde; CSV olarak indirilebilir',
        ],
        link: "Anketler'i inceleyin",
        href: `${b}/features/surveys`,
        figure: 'survey',
      },
      {
        id: 'attendance',
        tab: 'Mesai takibi',
        name: 'Mesai takibi',
        body: 'Personel kapıdaki QR kodu girerken ve çıkarken kendi telefonuyla okutur. Yazdırdığınız kod sabittir; telefonun yeri, düğmeye dokunulunca bir kez kapının yeriyle karşılaştırılır ve saklanmaz. Kimin içeride olduğunu ve kimin geciktiğini gün çizelgesinde görürsünüz.',
        points: [
          'Uygulama yok; personel numarası yalnız ilk seferde yazılır',
          'Geç kalanlar, çalışma süreleri ve her pazartesi e-posta özeti',
          'Çalışan kendi panelinde vardiyasını görür, izin ister',
        ],
        link: 'Mesai takibini inceleyin',
        href: `${b}/features/attendance`,
        figure: 'staff-hours',
      },
      {
        id: 'audits',
        tab: 'Denetim Merkezi',
        name: 'Denetim Merkezi',
        body: 'Hijyen, açılış ve vardiya devri için kontrol listeleri, işe alım için testler hazırlayın. Ekibiniz giriş yapmadan, paylaştığınız bağlantıdan doldurur; puan otomatik hesaplanır.',
        points: [
          '6 soru tipi, fotoğraf dahil',
          '3 puanlama modu: yüzde, ağırlıklı, geçti / kaldı',
          '6 sektöre özel hazır şablon',
        ],
        link: "Denetim Merkezi'ni inceleyin",
        href: `${b}/features/audit-center`,
        figure: 'audit',
      },
    ];
  }
  return [
    {
      id: 'loyalty',
      tab: 'Loyalty card',
      name: 'Loyalty card',
      body: "A digital stamp or points card for cafés, restaurants, barbers and salons. Customers open it on their phone with the QR or an NFC tag at the counter — no app — and you scan their card with your own phone's camera to add a stamp.",
      points: [
        'Stamps or points; tiers and a birthday gift',
        "The stamp lands on the card on the customer's phone at once",
        'One card for all branches; nothing to do with reviews',
      ],
      link: 'Explore the loyalty card',
      href: `${b}/features/loyalty`,
      figure: 'loyalty-card',
    },
    {
      id: 'menu',
      tab: 'QR menu',
      name: 'QR menu',
      body: 'Upload a photo of the menu you have and the items and prices are written into a list; check them and confirm. Set the ready-made menu design to your colour; when a guest scans the QR code the menu opens on their phone. Mark a finished item sold out with one tap in the service view.',
      points: [
        'Set up from a photo or PDF, no typing',
        'A ready-made design; your own color, logo and cover image',
        'Add a description and allergen labels to every item',
        'Menu analytics: which items were viewed and which were opened',
      ],
      link: 'Explore the QR menu',
      href: `${b}/features/menu`,
      figure: 'qr-menu',
    },
    {
      id: 'surveys',
      tab: 'Surveys',
      name: 'Surveys',
      body: 'Build short surveys that open from a QR code, with star, 0–10 recommendation, short and long text and multiple-choice questions. Each question opens on its own screen on the phone.',
      points: [
        '5 question types, up to 30 questions per survey',
        '8 ready templates and a recommend score',
        'Results in the panel; export as CSV',
      ],
      link: 'Explore Surveys',
      href: `${b}/features/surveys`,
      figure: 'survey',
    },
    {
      id: 'attendance',
      tab: 'Staff hours',
      name: 'Staff hours',
      body: 'Staff scan the QR code at the door with their own phone on the way in and out. The printed code stays the same; when they tap the button, the phone’s position is compared with the door once and not stored. The day line shows who is in and who is late.',
      points: [
        'No app; staff type their number only the first time',
        'Late arrivals, hours worked and a summary by e-mail every Monday',
        'Staff see their shifts and ask for leave in a panel of their own',
      ],
      link: 'Explore staff hours',
      href: `${b}/features/attendance`,
      figure: 'staff-hours',
    },
    {
      id: 'audits',
      tab: 'Audit Center',
      name: 'Audit Center',
      body: 'Build checklists for hygiene, opening and shift handovers, and tests for hiring. Your team fills them in from a link you share, without signing in; the score is calculated automatically.',
      points: [
        '6 question types, photos included',
        '3 scoring modes: percentage, weighted, pass / fail',
        'Ready templates for 6 sectors',
      ],
      link: 'Explore the Audit Center',
      href: `${b}/features/audit-center`,
      figure: 'audit',
    },
  ];
}

export default function HomeBeyondReviews({ locale }: { locale: 'tr' | 'en' }) {
  const copy = COPY[locale];
  const base = `/${locale}`;
  const tabs = tools(locale).map((tool) => ({
    id: tool.id,
    label: tool.tab,
    content: (
      <div className="rt-duo rt-duo--even">
        <div className="rt-duo__text">
          <h3 className="rt-t-h3">{tool.name}</h3>
          <p className="rt-t-lead">{tool.body}</p>
          <ul className="rt-checklist">
            {tool.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
          <Link className="rt-link-arrow" href={tool.href}>
            {tool.link}
          </Link>
        </div>
        <ProductScene figure={tool.figure} lang={locale} />
      </div>
    ),
  }));

  return (
    <section id="beyond-reviews" className="rt-section" aria-labelledby="beyond-reviews-title">
      <div className="rt-container">
        <div className="rt-section-head">
          <div className="rt-section-head__text">
            <h2 id="beyond-reviews-title" className="rt-t-h1">
              {copy.title}
            </h2>
            <p className="rt-t-lead">{copy.lead}</p>
          </div>
          <Link className="rt-btn rt-btn--outline" href={`${base}/features`}>
            {copy.all}
          </Link>
        </div>
        <RtSegmented tabs={tabs} label={copy.tabsLabel} />
      </div>
    </section>
  );
}
