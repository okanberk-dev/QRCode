import type { Metadata } from 'next';
import Link from 'next/link';
import {
  FEATURE_SECTION_Y,
  FeatureCtaSection,
  FeatureFaqSection,
  FeaturePageShell,
  FeatureSectionHeading,
  type FeatureFaq,
} from '@/components/marketing/FeaturePageLayout';
import { PageHead, PulseSteps, SitePhoto } from '@/components/marketing/ritim/blocks';
import GoogleProfileCheck from '@/components/marketing/GoogleProfileCheck';
import { buildSolutionMetadata, solutionPath } from '@/lib/solution-schema';
import { buildPageGraph, howToNode } from '@/lib/seo/page';
import type { Locale } from '@/lib/translations';

// /solutions/google-profile-check — the free Google Business Profile check
// (no account). The tool (GoogleProfileCheck) calls /api/public/google-profile/*
// (guarded, daily-capped Places calls; nothing stored, CLAUDE.md §5.1.2).
// Static (ISR from the locale layout): reads only `params`.
// JSON-LD: WebPage + BreadcrumbList + HowTo from the visible steps + FAQPage from the visible FAQ.

const SLUG = 'google-profile-check';

interface Item {
  title: string;
  body: string;
}

interface Copy {
  meta: { title: string; description: string };
  breadcrumb: { solutions: string; current: string };
  h1: string;
  lead: string;
  facts: readonly string[];
  toolLabel: string;
  how: { title: string; lead: string; steps: readonly Item[] };
  checks: { title: string; lead: string; items: readonly Item[] };
  next: { title: string; lead: string; items: readonly Item[]; link: string };
  faq: { title: string; items: readonly FeatureFaq[] };
  ctaTitle: string;
}

const COPY: Record<Locale, Copy> = {
  tr: {
    meta: {
      title: 'Ücretsiz Google işletme profili analizi',
      description:
        'İşletmenizin Google puanını, yorum sayısını ve profilindeki eksikleri ücretsiz görün: telefon, saatler, fotoğraflar, kategori. Kayıt gerekmez.',
    },
    breadcrumb: { solutions: 'Çözümler', current: 'Google profil analizi' },
    h1: 'Ücretsiz Google işletme profili analizi',
    lead: 'İşletmenizin adını yazın; Google’daki puanınızı, yorum sayınızı ve profilinizde eksik kalan bilgileri hemen görün. Hesap açmanız gerekmez.',
    facts: ['Kayıt gerekmez', 'Ücretsiz', 'Arama kaydedilmez'],
    toolLabel: 'Google profil analizi',
    how: {
      title: 'Google profiliniz üç adımda nasıl incelenir',
      lead: 'Araç, Google Haritalar’da herkese açık görünen bilgileri okur. Google hesabınızla giriş yapmanız gerekmez.',
      steps: [
        { title: 'İşletmenizi arayın', body: 'İşletmenizin adını ve semtini yazın. Google Haritalar’daki eşleşen kayıtlar listelenir.' },
        { title: 'Kaydınızı seçin', body: 'Listeden kendi işletmenizi seçin. Birden çok şubeniz varsa adrese bakarak doğru kaydı bulun.' },
        { title: 'Raporu okuyun', body: 'Puanınızı, yorum sayınızı ve altı temel bilginin durumunu görün. Eksik olan her maddenin yanında ne yapmanız gerektiği yazar. Raporun altında Google yorum bağlantınız da durur.' },
      ],
    },
    checks: {
      title: 'Google profilinde kontrol edilen altı bilgi',
      lead: 'Müşteriler bir işletmeyi Google’da ararken önce bu bilgilere bakar. Eksik bilgi, müşterinin sizi aramasını ya da size gelmesini zorlaştırır.',
      items: [
        { title: 'Telefon', body: 'Müşterinin profilden tek dokunuşla sizi arayabilmesi için telefon numaranız görünmeli.' },
        { title: 'Web sitesi', body: 'Siteniz ya da çevrim içi menünüz varsa bağlantısı profilde olmalı.' },
        { title: 'Çalışma saatleri', body: 'Saatler girilmemişse müşteri açık olup olmadığınızı göremez.' },
        { title: 'Fotoğraflar', body: 'Dış cephe, iç mekân ve ürünlerinizden en az dört fotoğraf öneriyoruz.' },
        { title: 'İşletme durumu', body: 'Profilde yanlışlıkla “Geçici olarak kapalı” ya da “Kalıcı olarak kapandı” görünmemeli.' },
        { title: 'Kategori', body: 'Doğru ana kategori, müşterinin sizi doğru aramalarda bulmasını sağlar.' },
      ],
    },
    next: {
      title: 'Raporun ardından neler yapabilirsiniz',
      lead: 'Profil bilgilerini Google İşletme Profili’nden siz düzenlersiniz. Buaze, profilinizi takip etmenize ve müşterilerinizden puan toplamanıza yardımcı olur.',
      items: [
        {
          title: 'Eksik bilgileri Google’da tamamlayın',
          body: 'Telefon, saatler, fotoğraflar ve kategori Google İşletme Profili’nden eklenir. Değişikliklerin Google’da görünmesi biraz zaman alabilir.',
        },
        {
          title: 'QR kodla müşteri puanı toplayın',
          body: 'Buaze’deki QR kod müşteriye önce puan sorar: belirlediğiniz eşik ve üzerindeki puanlarda Google yorum sayfanız açılır, eşiğin altında müşteri önce size yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur.',
        },
        {
          title: 'Profilinizi panelden takip edin',
          body: 'Buaze panelindeki Google İşletme Profili sayfası bu kontrol listesini, puanınızı ve son yorumlarınızı her girişinizde gösterir.',
        },
      ],
      link: 'Google yorumları özelliğini inceleyin',
    },
    faq: {
      title: 'Google profil analizi hakkında sorular',
      items: [
        {
          q: 'Google profil analizi ücretsiz mi?',
          a: 'Evet. Hesap açmadan ücretsiz kullanabilirsiniz. Kötüye kullanımı önlemek için günlük deneme sayısı sınırlıdır.',
        },
        {
          q: 'Hangi bilgilere bakıyorsunuz?',
          a: 'Google Haritalar’da herkese açık görünen bilgilere: puan, yorum sayısı, telefon, web sitesi, çalışma saatleri, fotoğraf sayısı, işletme durumu ve kategori. Yorum metinlerini okumayız.',
        },
        {
          q: 'Aramamı ya da sonuçları saklıyor musunuz?',
          a: 'Hayır. Rapor yalnızca tarayıcınızda gösterilir; yazdığınız arama ve Google’dan gelen bilgiler kaydedilmez. Ücretsiz hesap açarsanız yalnızca seçtiğiniz Google kaydının kimliği işletmenize bağlanır.',
        },
        {
          q: 'Google yorum bağlantımı buradan alabilir miyim?',
          a: 'Evet. İşletmenizi seçtiğinizde raporun altında, müşterinin Google’da yorum yazma penceresini açan bağlantı görünür. Bağlantıyı kopyalayabilir ya da tek tıkla ücretsiz QR oluşturucuda karta çevirebilirsiniz.',
        },
        {
          q: 'Eksikleri Buaze düzeltebilir mi?',
          a: 'Hayır. Profil bilgileri Google İşletme Profili’nden işletme sahibi tarafından düzenlenir. Buaze, profilinizi takip etmenize, QR kodla müşteri puanı toplamanıza ve gelen geri bildirimleri tek yerde görmenize yardımcı olur.',
        },
        {
          q: 'İşletmem listede çıkmıyor, ne yapmalıyım?',
          a: 'Adı kısaltmayı ya da semt eklemeyi deneyin. İşletmenizin Google’da kaydı yoksa önce Google İşletme Profili oluşturmanız gerekir.',
        },
        {
          q: 'Google puanımı nasıl yükseltebilirim?',
          a: 'Puanı doğrudan değiştirmenin bir yolu yoktur ve yorum karşılığında indirim ya da hediye vermek Google kurallarına aykırıdır. Yapabileceğiniz şey, profil bilgilerinizi tamamlamak, müşterilerin deneyimini paylaşmasını kolaylaştırmak ve düşük puanlara yanıt vermektir.',
        },
      ],
    },
    ctaTitle: 'Google profilinizi Buaze ile takip edin',
  },
  en: {
    meta: {
      title: 'Free Google Business Profile check',
      description:
        'See your business’s Google rating, review count and what its profile is missing, for free: phone, hours, photos, category. No sign-up needed.',
    },
    breadcrumb: { solutions: 'Solutions', current: 'Google profile check' },
    h1: 'Free Google Business Profile check',
    lead: 'Type your business name and see your Google rating, review count and the details missing from your profile right away. No account needed.',
    facts: ['No sign-up', 'Free', 'Your search is not stored'],
    toolLabel: 'Google profile check',
    how: {
      title: 'How to check your Google profile in three steps',
      lead: 'The tool reads what is publicly shown on Google Maps. You don’t sign in with your Google account.',
      steps: [
        { title: 'Search for your business', body: 'Type your business name and area. Matching Google Maps listings appear.' },
        { title: 'Pick your listing', body: 'Choose your own business from the list. If you have several branches, check the address to find the right one.' },
        { title: 'Read the report', body: 'See your rating, review count and the state of six profile basics. Each missing item says what to do next. Your Google review link is under the report.' },
      ],
    },
    checks: {
      title: 'The six details checked on your Google profile',
      lead: 'Customers look at these details first when they find a business on Google. Missing details make it harder for them to call or visit you.',
      items: [
        { title: 'Phone', body: 'Your number should be shown so customers can call you from the profile with one tap.' },
        { title: 'Website', body: 'If you have a site or an online menu, its link should be on the profile.' },
        { title: 'Opening hours', body: 'Without hours, customers can’t tell whether you’re open.' },
        { title: 'Photos', body: 'We suggest at least four photos of the exterior, the interior and your products.' },
        { title: 'Business status', body: 'The profile shouldn’t show “Temporarily closed” or “Permanently closed” by mistake.' },
        { title: 'Category', body: 'The right main category helps customers find you in the right searches.' },
      ],
    },
    next: {
      title: 'What you can do after the report',
      lead: 'You edit your profile details in Google Business Profile. Buaze helps you keep an eye on your profile and collect ratings from your customers.',
      items: [
        {
          title: 'Complete the missing details on Google',
          body: 'Phone, hours, photos and category are added in Google Business Profile. Changes can take a while to show on Google.',
        },
        {
          title: 'Collect customer ratings with a QR code',
          body: 'The Buaze QR code asks for a rating first: at or above the threshold you set, your Google review page opens; below it, the customer can write to you first and the public review link stays on the same screen.',
        },
        {
          title: 'Keep an eye on your profile in the panel',
          body: 'The Google Business Profile page in the Buaze panel shows this checklist, your rating and your latest reviews every time you sign in.',
        },
      ],
      link: 'See the Google reviews feature',
    },
    faq: {
      title: 'Questions about the Google profile check',
      items: [
        {
          q: 'Is the Google profile check free?',
          a: 'Yes. You can use it for free without an account. To prevent abuse, the number of checks per day is limited.',
        },
        {
          q: 'What do you look at?',
          a: 'What is publicly shown on Google Maps: rating, review count, phone, website, opening hours, number of photos, business status and category. We don’t read review texts.',
        },
        {
          q: 'Do you store my search or the results?',
          a: 'No. The report is shown only in your browser; your search and the details from Google are not stored. If you open a free account, only the ID of the Google listing you pick is linked to your business.',
        },
        {
          q: 'Can I get my Google review link here?',
          a: 'Yes. When you pick your business, the link that opens the Google window for writing a review appears under the report. Copy it, or turn it into a card in the free QR code generator with one click.',
        },
        {
          q: 'Can Buaze fix what is missing?',
          a: 'No. The business owner edits the profile details in Google Business Profile. Buaze helps you keep an eye on your profile, collect customer ratings with a QR code and see that feedback in one place.',
        },
        {
          q: 'My business doesn’t show up. What should I do?',
          a: 'Try a shorter name or add the area. If your business has no Google listing, you first need to create a Google Business Profile.',
        },
        {
          q: 'How can I raise my Google rating?',
          a: 'There is no way to change the rating directly, and offering discounts or gifts for reviews breaks Google’s rules. What you can do is complete your profile details, make it easy for customers to share their experience and reply to low ratings.',
        },
      ],
    },
    ctaTitle: 'Keep an eye on your Google profile with Buaze',
  },
};

function resolveLocale(raw: string): Locale {
  return raw === 'en' ? 'en' : 'tr';
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = resolveLocale((await params).locale);
  return buildSolutionMetadata({ locale, slug: SLUG, ...COPY[locale].meta });
}

export default async function GoogleProfileCheckPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = resolveLocale((await params).locale);
  const copy = COPY[locale];
  const base = `/${locale}`;
  const jsonLd = buildPageGraph({
    locale,
    path: solutionPath(SLUG),
    name: copy.h1,
    description: copy.meta.description,
    photo: 'google-profil-2',
    crumbs: [{ name: copy.breadcrumb.solutions, path: '/solutions' }, { name: copy.breadcrumb.current }],
    faqs: copy.faq.items,
    nodes: [howToNode(locale, solutionPath(SLUG), { name: copy.how.title, description: copy.how.lead, steps: copy.how.steps })],
  });

  return (
    <FeaturePageShell locale={locale} jsonLd={jsonLd}>
      <PageHead
        locale={locale}
        crumbs={[{ label: copy.breadcrumb.solutions, href: `${base}/solutions` }, { label: copy.breadcrumb.current }]}
        title={copy.h1}
        lead={copy.lead}
        facts={copy.facts}
        titleId="gpc-title"
      />

      <section aria-label={copy.toolLabel} className="pb-[56px] lg:pb-[88px]">
        <div className="rt-container">
          <GoogleProfileCheck locale={locale} />
        </div>
      </section>

      {/* How it works (steps feed the HowTo JSON-LD) */}
      <section aria-labelledby="gpc-how-title" className={FEATURE_SECTION_Y}>
        <div className="rt-container">
          <div className="rt-panel">
            <FeatureSectionHeading id="gpc-how-title" title={copy.how.title} lead={copy.how.lead} />
            <div className="mt-12 lg:mt-16">
              <PulseSteps items={copy.how.steps} idPrefix="step" />
            </div>
          </div>
        </div>
      </section>

      {/* What is checked */}
      <section aria-labelledby="gpc-checks-title" className={FEATURE_SECTION_Y}>
        <div className="rt-container">
          <FeatureSectionHeading id="gpc-checks-title" title={copy.checks.title} lead={copy.checks.lead} />
          <ul className="rt-ruled mt-12 lg:mt-16">
            {copy.checks.items.map((item) => (
              <li key={item.title}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* After the report */}
      <section aria-labelledby="gpc-next-title" className={FEATURE_SECTION_Y}>
        <div className="rt-container rt-duo">
          <figure className="rt-photo" style={{ aspectRatio: '4 / 3' }}>
            <SitePhoto name="google-profil-2" locale={locale} sizes="(max-width: 1023px) 92vw, 700px" />
          </figure>
          <div className="rt-duo__text">
            <h2 id="gpc-next-title" className="rt-t-h2">
              {copy.next.title}
            </h2>
            <p className="rt-t-lead">{copy.next.lead}</p>
            <ul className="rt-rows rt-rows--stack w-full">
              {copy.next.items.map((item) => (
                <li key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </li>
              ))}
            </ul>
            <Link href={`${base}/features/google-reviews`} className="rt-link-arrow">
              {copy.next.link}
            </Link>
          </div>
        </div>
      </section>

      <FeatureFaqSection locale={locale} title={copy.faq.title} items={copy.faq.items} />

      <div className="h-10 lg:h-16" />
      <FeatureCtaSection locale={locale} title={copy.ctaTitle} />
    </FeaturePageShell>
  );
}
