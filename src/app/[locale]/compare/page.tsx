import type { Metadata } from 'next';
import Link from 'next/link';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import ComparisonTable, { type ComparisonColumn, type ComparisonRow } from '@/components/marketing/commercial/ComparisonTable';
import { FEATURE_SECTION_Y, FeatureCtaSection, FeatureFaqSection, FeatureSectionHeading } from '@/components/marketing/FeaturePageLayout';
import { PhotoHero } from '@/components/marketing/ritim/blocks';
import { jsonLdString } from '@/lib/seo/json-ld';
import { buildPageGraph, buildPageMetadata } from '@/lib/seo/page';
import { getActivePlans } from '@/lib/subscription-plans';
import { cheapestPlanFor, formatPlanPrice } from '@/lib/plan-offer';
import type { Locale } from '@/lib/translations';

// ISR: inherits `revalidate = 3600` from `[locale]/layout.tsx`.

const META = {
  tr: {
    title: 'Yorum toplama yöntemleri: statik QR, Excel, kâğıt',
    description:
      'Statik QR kod, Excel tablosu, kâğıt form ve Buaze’yi karşılaştırın: puan kaydı, herkese açık yorum bağlantısı, düşük puanda e-posta ve maliyet tek tabloda.',
  },
  en: {
    title: 'Ways to collect reviews: static QR, Excel, paper',
    description:
      'Compare a static QR code, a spreadsheet, a paper form and Buaze: rating capture, public review links, low-rating e-mail alerts and cost, side by side.',
  },
} as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const lang = (await params).locale === 'en' ? 'en' : 'tr';
  return buildPageMetadata({ locale: lang, path: '/compare', ...META[lang] });
}

function buildCopy(locale: 'tr' | 'en', from: string) {
  const tr = locale === 'tr';
  const columns: ComparisonColumn[] = [
    { key: 'buaze', label: 'Buaze', highlight: true },
    { key: 'qr', label: tr ? 'Statik QR kod' : 'Static QR code' },
    { key: 'sheet', label: tr ? 'Excel veya E-Tablolar' : 'Excel or Sheets' },
    { key: 'paper', label: tr ? 'Kâğıt form' : 'Paper form' },
  ];
  const rows: ComparisonRow[] = tr
    ? [
        {
          label: 'Müşterinin puanını kaydetme',
          cells: {
            buaze: { kind: 'yes', text: 'Yüksek puan kendiliğinden, düşük puan form gönderilince' },
            qr: { kind: 'no', text: 'Yok, yalnızca bağlantıyı açar' },
            sheet: { kind: 'partial', text: 'Siz elle girersiniz' },
            paper: { kind: 'partial', text: 'Formları siz toplarsınız' },
          },
        },
        {
          label: 'Herkese açık yorum bağlantısı',
          cells: {
            buaze: { kind: 'yes', text: '10 platformdan seçtiğiniz' },
            qr: { kind: 'yes', text: 'Koda yazdığınız tek bağlantı' },
            sheet: { kind: 'no', text: 'Yok' },
            paper: { kind: 'no', text: 'Yok' },
          },
        },
        {
          label: 'Size özel geri bildirim formu',
          cells: {
            buaze: { kind: 'yes', text: 'Eşiğin altındaki puanlarda' },
            qr: { kind: 'no', text: 'Yok' },
            sheet: { kind: 'no', text: 'Yok' },
            paper: { kind: 'yes', text: 'Kâğıt üzerinde' },
          },
        },
        {
          label: 'Düşük puanda anında haber',
          cells: {
            buaze: { kind: 'yes', text: '1–3 yıldızda e-posta' },
            qr: { kind: 'no', text: 'Yok' },
            sheet: { kind: 'no', text: 'Yok' },
            paper: { kind: 'no', text: 'Yok' },
          },
        },
        {
          label: 'Hedefi yeniden basmadan değiştirme',
          cells: {
            buaze: { kind: 'yes', text: 'Panelden' },
            qr: { kind: 'no', text: 'Yeniden baskı gerekir' },
            sheet: { kind: 'na', text: 'Uygulanmaz' },
            paper: { kind: 'na', text: 'Uygulanmaz' },
          },
        },
        {
          label: 'Müşteriye yanıt',
          cells: {
            buaze: { kind: 'yes', text: 'E-posta bırakan müşteriye; Pulse AI taslağı ayrı bir modül' },
            qr: { kind: 'no', text: 'Yok' },
            sheet: { kind: 'partial', text: 'Ayrı bir e-postayla' },
            paper: { kind: 'no', text: 'Yok' },
          },
        },
        {
          label: 'Raporlar',
          cells: {
            buaze: { kind: 'yes', text: 'Hazır grafikler ve CSV' },
            qr: { kind: 'no', text: 'Yok' },
            sheet: { kind: 'partial', text: 'Grafikleri siz kurarsınız' },
            paper: { kind: 'no', text: 'Yok' },
          },
        },
        {
          label: 'Maliyet',
          cells: {
            buaze: {
              kind: 'text',
              text:
                from === 'free'
                  ? '14 gün tüm ek modüller ücretsiz; sonra ücretsiz Genel paket, modüller tek tek ücretli'
                  : from
                    ? `14 gün ücretsiz; paketler işletme başına ${from}/ay’dan başlar`
                    : '14 gün ücretsiz',
            },
            qr: { kind: 'text', text: 'Ücretsiz' },
            sheet: { kind: 'text', text: 'Mevcut lisansınız' },
            paper: { kind: 'text', text: 'Baskı maliyeti' },
          },
        },
      ]
    : [
        {
          label: 'Recording the customer’s rating',
          cells: {
            buaze: { kind: 'yes', text: 'High ratings on their own, low ratings when the form is sent' },
            qr: { kind: 'no', text: 'No, it only opens a link' },
            sheet: { kind: 'partial', text: 'You type it in' },
            paper: { kind: 'partial', text: 'You collect the forms' },
          },
        },
        {
          label: 'Public review link',
          cells: {
            buaze: { kind: 'yes', text: 'The one you pick from 10 platforms' },
            qr: { kind: 'yes', text: 'The single link in the code' },
            sheet: { kind: 'no', text: 'None' },
            paper: { kind: 'no', text: 'None' },
          },
        },
        {
          label: 'Private feedback form',
          cells: {
            buaze: { kind: 'yes', text: 'For ratings below your threshold' },
            qr: { kind: 'no', text: 'None' },
            sheet: { kind: 'no', text: 'None' },
            paper: { kind: 'yes', text: 'On paper' },
          },
        },
        {
          label: 'Instant notice of low ratings',
          cells: {
            buaze: { kind: 'yes', text: 'E-mail for 1–3 stars' },
            qr: { kind: 'no', text: 'None' },
            sheet: { kind: 'no', text: 'None' },
            paper: { kind: 'no', text: 'None' },
          },
        },
        {
          label: 'Changing the target without reprinting',
          cells: {
            buaze: { kind: 'yes', text: 'From the panel' },
            qr: { kind: 'no', text: 'Needs a reprint' },
            sheet: { kind: 'na', text: 'Not applicable' },
            paper: { kind: 'na', text: 'Not applicable' },
          },
        },
        {
          label: 'Replying to the customer',
          cells: {
            buaze: { kind: 'yes', text: 'By e-mail if they left an address; Pulse AI drafts are a separate module' },
            qr: { kind: 'no', text: 'None' },
            sheet: { kind: 'partial', text: 'In a separate e-mail' },
            paper: { kind: 'no', text: 'None' },
          },
        },
        {
          label: 'Reports',
          cells: {
            buaze: { kind: 'yes', text: 'Ready-made charts and CSV' },
            qr: { kind: 'no', text: 'None' },
            sheet: { kind: 'partial', text: 'You build the charts' },
            paper: { kind: 'no', text: 'None' },
          },
        },
        {
          label: 'Cost',
          cells: {
            buaze: {
              kind: 'text',
              text:
                from === 'free'
                  ? 'Every add-on module free for 14 days; then the free General plan, modules priced one by one'
                  : from
                    ? `14 days free; plans start at ${from}/month per business`
                    : '14 days free',
            },
            qr: { kind: 'text', text: 'Free' },
            sheet: { kind: 'text', text: 'Your existing licence' },
            paper: { kind: 'text', text: 'Printing costs' },
          },
        },
      ];

  return tr
    ? {
        title: 'Yorum toplama yöntemlerini karşılaştırın',
        lead:
          'Statik QR kod, Excel tablosu ve kâğıt form bazı işletmeler için yeterlidir. Hangisinin ne zaman yettiğini ve Buaze’nin neyi farklı yaptığını tek tabloda görün.',
        heroPrimary: 'Ücretsiz deneyin',
        heroSecondary: 'Paketleri görün',
        tableTitle: 'Dört yöntem, aynı sorular',
        tableLead:
          'Tablo, her yöntemin bugün neyi yapıp neyi yapmadığını gösterir. Buaze sütunundaki her madde üründe çalışan bir özelliktir.',
        tableCaption: 'Buaze, statik QR kod, Excel ve kâğıt formun karşılaştırması',
        featureLabel: 'Ne lazım?',
        scrollHint: 'Tüm sütunları görmek için tabloyu yana kaydırın.',
        whenTitle: 'Her yöntemin yeri var',
        whenLead: 'İşletmenizin ihtiyacı küçükse ücretsiz yöntemlerle başlamak mantıklıdır. Şu durumlar sınırı gösterir.',
        cards: [
          {
            title: 'Statik QR kod',
            body:
              'Tek bir işletmeniz ve tek bir yorum bağlantınız varsa, geri bildirimi takip etmeniz de gerekmiyorsa ücretsiz bir statik QR yeterlidir. Bağlantınız değiştiğinde kodu yeniden basmanız gerekir.',
            links: [
              { href: '/solutions/qr-generator', label: 'Ücretsiz QR kod oluşturun' },
            ],
          },
          {
            title: 'Excel veya Google E-Tablolar',
            body:
              'Ayda birkaç geri bildirim alıyorsanız ve kayıtları tek kişi tutuyorsa bir tablo iş görür. Geri bildirimi müşteriden alıp tabloya sizin girmeniz gerekir; düşük bir puanı da ancak tabloyu açtığınızda görürsünüz.',
            links: [],
          },
          {
            title: 'Kâğıt form',
            body:
              'Müşteri masada yazmayı tercih ediyorsa kâğıt form işe yarar. Formları toplamak, okumak ve sonuçları bir yere aktarmak ise size kalır.',
            links: [],
          },
        ],
        faqTitle: 'Yöntemler hakkında sorular',
        faqs: [
          {
            q: 'Statik QR kod ile Buaze QR kodu arasındaki fark nedir?',
            a: 'Statik QR kod, içine yazılan tek bağlantıyı açar; puan kaydetmez ve bağlantı değişirse yeniden basılır. Buaze’deki QR kod önce puan ekranını açar. Belirlediğiniz eşik ve üzerindeki puanı kaydedip yorum sayfasını açar; altında özel geri bildirim formunu gösterir ve puanı form gönderilince kaydeder. Varsayılan platformu panelden değiştirirsiniz, kodu yeniden basmazsınız.',
          },
          {
            q: 'Müşteri geri bildirimini Excel’de takip etmek yeterli mi?',
            a: 'Ayda birkaç geri bildirim geliyorsa yeterli olabilir. Kayıtları elle girersiniz, düşük puanda uyarı gelmez ve grafikleri kendiniz kurarsınız. Buaze geri bildirimleri kendisi kaydeder; isterseniz hepsini CSV olarak indirip Excel’de de açarsınız.',
          },
          {
            q: 'Kâğıt anket formundan QR koda geçmek için ne gerekir?',
            a: 'Bir QR kod ve onu koyacağınız bir yer yeterlidir. Buaze’de ilk QR kodunuz kurulumda hazır olur; masa kartı, çıkartma ya da adisyon kartı olarak yazdırırsınız. Müşteri uygulama indirmez, telefonunun tarayıcısında puan verir.',
          },
          ...(from === 'free'
            ? [
                {
                  q: 'Buaze’nin ücretsiz paketi var mı?',
                  a: 'Evet. 14 günlük denemede tüm ek modüller açıktır. Deneme bitince ücretsiz Genel pakette devam edersiniz; ek modülleri tek tek seçip aylık alırsınız. Kredi kartı istenmez, otomatik çekim yapılmaz.',
                },
              ]
            : []),
        ],
        ctaTitle: 'Buaze’yi kendi işletmenizde deneyin',
        crumb: 'Karşılaştırma',
        columns,
        rows,
      }
    : {
        title: 'Compare ways to collect reviews',
        lead:
          'A static QR code, a spreadsheet or a paper form is enough for some businesses. See when each one is enough and what Buaze does differently, in one table.',
        heroPrimary: 'Start free trial',
        heroSecondary: 'See plans',
        tableTitle: 'Four methods, the same questions',
        tableLead:
          'The table shows what each method does and does not do today. Every item in the Buaze column is a feature that works in the product.',
        tableCaption: 'Comparison of Buaze, a static QR code, a spreadsheet and a paper form',
        featureLabel: 'What you need',
        scrollHint: 'Scroll the table sideways to see every column.',
        whenTitle: 'Each method has its place',
        whenLead: 'If your needs are small, starting with a free method makes sense. These are the signs you have outgrown it.',
        cards: [
          {
            title: 'Static QR code',
            body:
              'If you run one business with one review link and do not need to track feedback, a free static QR code is enough. When your link changes, you have to reprint the code.',
            links: [
              { href: '/solutions/qr-generator', label: 'Create a free QR code' },
            ],
          },
          {
            title: 'Excel or Google Sheets',
            body:
              'If you get a few pieces of feedback a month and one person keeps the records, a spreadsheet does the job. You have to collect the feedback and type it in yourself, and you only see a low rating when you open the sheet.',
            links: [],
          },
          {
            title: 'Paper form',
            body:
              'If customers prefer to write at the table, a paper form works. Collecting the forms, reading them and moving the results somewhere is up to you.',
            links: [],
          },
        ],
        faqTitle: 'Questions about the methods',
        faqs: [
          {
            q: 'What is the difference between a static QR code and a Buaze QR code?',
            a: 'A static QR code opens the single link written into it; it records no rating and has to be reprinted when the link changes. A Buaze QR code opens a rating screen first. At or above the threshold you set, it records the rating and opens the review page; below it, it shows a private feedback form and records the rating when the form is sent. You change the default platform in the panel without reprinting.',
          },
          {
            q: 'Is a spreadsheet enough to track customer feedback?',
            a: 'It can be if you get a few pieces of feedback a month. You type the records in yourself, there is no alert for a low rating and you build the charts. Buaze records feedback on its own; you can still download everything as CSV and open it in Excel.',
          },
          {
            q: 'What do I need to move from paper forms to a QR code?',
            a: 'A QR code and a place to put it. In Buaze your first QR code is ready during setup; print it as a table card, a sticker or a bill card. Customers install nothing and rate in their phone’s browser.',
          },
          ...(from === 'free'
            ? [
                {
                  q: 'Is there a free Buaze plan?',
                  a: 'Yes. Every add-on module is on during the 14-day trial. After it you continue on the free General plan and add modules one by one, paid monthly. No credit card is needed and nothing is charged automatically.',
                },
              ]
            : []),
        ],
        ctaTitle: 'Try Buaze in your own business',
        crumb: 'Comparison',
        columns,
        rows,
      };
}

export default async function ComparePage({ params }: { params: Promise<{ locale: Locale }> }) {
  const locale = (await params).locale === 'en' ? 'en' : 'tr';
  const base = `/${locale}`;
  let from = '';
  try {
    const first = cheapestPlanFor(await getActivePlans(locale), {});
    // Genel (free base, CLAUDE.md §15.2): the comparison says "free" instead of a price.
    if (first) from = first.freeBase ? 'free' : formatPlanPrice(first, locale);
  } catch {
    from = '';
  }
  const copy = buildCopy(locale, from);

  const jsonLd = buildPageGraph({
    locale,
    path: '/compare',
    name: copy.title,
    description: META[locale].description,
    photo: 'dort-yontem',
    crumbs: [{ name: copy.crumb }],
    faqs: copy.faqs,
  });

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <MarketingNavbar locale={locale} />
      <main id="main-content">
        <PhotoHero locale={locale} crumbs={[{ label: copy.crumb }]} title={copy.title} lead={copy.lead} photo="dort-yontem" titleId="compare-title">
          <div className="rt-btn-group">
            <Link href={`${base}/auth/register`} rel="nofollow" className="rt-btn rt-btn--primary">
              {copy.heroPrimary}
            </Link>
            <Link href={`${base}/pricing`} className="rt-btn rt-btn--outline">
              {copy.heroSecondary}
            </Link>
          </div>
        </PhotoHero>

        <section aria-labelledby="compare-table-title" className="py-[72px] lg:py-[112px]">
          <div className="rt-container">
            <FeatureSectionHeading id="compare-table-title" title={copy.tableTitle} lead={copy.tableLead} />
            <p className="rt-hint mt-8 md:hidden">{copy.scrollHint}</p>
            <div className="mt-3 md:mt-12">
              <ComparisonTable caption={copy.tableCaption} featureLabel={copy.featureLabel} columns={copy.columns} rows={copy.rows} minWidth={860} />
            </div>
          </div>
        </section>

        <section aria-labelledby="compare-when-title" className={FEATURE_SECTION_Y}>
          <div className="rt-container">
            <FeatureSectionHeading id="compare-when-title" title={copy.whenTitle} lead={copy.whenLead} />
            <ul className="rt-ruled mt-12 lg:mt-16">
              {copy.cards.map((card) => (
                <li key={card.title}>
                  <h3>{card.title}</h3>
                  <p>{card.body}</p>
                  {card.links.map((link) => (
                    <Link key={link.href} href={`${base}${link.href}`} className="rt-link-arrow mt-4">
                      {link.label}
                    </Link>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <FeatureFaqSection locale={locale} title={copy.faqTitle} items={copy.faqs} />

        <div className="h-10 lg:h-16" />
        <FeatureCtaSection locale={locale} title={copy.ctaTitle} />
      </main>
      <MarketingFooter locale={locale} />
    </div>
  );
}
