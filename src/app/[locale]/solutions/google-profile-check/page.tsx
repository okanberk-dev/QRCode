import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  ChevronRight,
  Clock,
  Globe,
  Image as ImageIcon,
  LayoutGrid,
  Phone,
  Store,
} from 'lucide-react';
import {
  FEATURE_CARD,
  FEATURE_CONTAINER,
  FEATURE_SECTION_Y,
  FEATURE_TEXT_LINK,
  FeatureCtaSection,
  FeatureFaqSection,
  FeaturePageShell,
  FeatureSectionHeading,
  type FeatureFaq,
} from '@/components/marketing/FeaturePageLayout';
import GoogleProfileCheck from '@/components/marketing/GoogleProfileCheck';
import { buildSolutionMetadata, solutionUrl } from '@/lib/solution-schema';
import { buildHowToSchema } from '@/lib/seo/howto-schema';
import { SITE_URL } from '@/lib/site';
import type { Locale } from '@/lib/translations';

// /solutions/google-profile-check — the free Google Business Profile check
// (no account). The tool (GoogleProfileCheck) calls /api/public/google-profile/*
// (guarded, daily-capped Places calls; nothing stored, CLAUDE.md §5.1.2).
// Static (ISR from the locale layout): reads only `params`.
// JSON-LD: BreadcrumbList + HowTo from the visible steps + FAQPage from the visible FAQ.

const SLUG = 'google-profile-check';

interface Item {
  title: string;
  body: string;
}

interface Copy {
  meta: { title: string; description: string };
  breadcrumb: { label: string; home: string; solutions: string; current: string };
  eyebrow: string;
  h1: string;
  lead: string;
  facts: readonly string[];
  toolLabel: string;
  how: { eyebrow: string; title: string; lead: string; steps: readonly Item[] };
  checks: { eyebrow: string; title: string; lead: string; items: readonly Item[] };
  next: { eyebrow: string; title: string; lead: string; items: readonly Item[]; link: string };
  faq: { eyebrow: string; title: string; items: readonly FeatureFaq[] };
  ctaTitle: string;
}

const CHECK_ICONS = [Phone, Globe, Clock, ImageIcon, Store, LayoutGrid] as const;

const COPY: Record<Locale, Copy> = {
  tr: {
    meta: {
      title: 'Ücretsiz Google işletme profili analizi',
      description:
        'İşletmenizin Google puanını, yorum sayısını ve profilindeki eksikleri ücretsiz görün: telefon, saatler, fotoğraflar, kategori. Kayıt gerekmez.',
    },
    breadcrumb: { label: 'Sayfa konumu', home: 'Ana sayfa', solutions: 'Çözümler', current: 'Google profil analizi' },
    eyebrow: 'Ücretsiz araç',
    h1: 'Ücretsiz Google işletme profili analizi',
    lead: 'İşletmenizin adını yazın; Google’daki puanınızı, yorum sayınızı ve profilinizde eksik kalan bilgileri hemen görün. Hesap açmanız gerekmez.',
    facts: ['Kayıt gerekmez', 'Ücretsiz', 'Arama kaydedilmez'],
    toolLabel: 'Google profil analizi',
    how: {
      eyebrow: 'Nasıl çalışır',
      title: 'Google profiliniz üç adımda nasıl incelenir',
      lead: 'Araç, Google Haritalar’da herkese açık görünen bilgileri okur. Google hesabınızla giriş yapmanız gerekmez.',
      steps: [
        { title: 'İşletmenizi arayın', body: 'İşletmenizin adını ve semtini yazın. Google Haritalar’daki eşleşen kayıtlar listelenir.' },
        { title: 'Kaydınızı seçin', body: 'Listeden kendi işletmenizi seçin. Birden çok şubeniz varsa adrese bakarak doğru kaydı bulun.' },
        { title: 'Raporu okuyun', body: 'Puanınızı, yorum sayınızı ve altı temel bilginin durumunu görün. Eksik olan her maddenin yanında ne yapmanız gerektiği yazar. Raporun altında Google yorum bağlantınız da durur.' },
      ],
    },
    checks: {
      eyebrow: 'Neye bakıyoruz',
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
      eyebrow: 'Sonra',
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
      eyebrow: 'Sık sorulan sorular',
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
          a: 'Hayır. Profil bilgileri Google İşletme Profili’nden işletme sahibi tarafından düzenlenir. Buaze, profilinizi takip etmenize, QR kodla müşteri puanı toplamanıza ve yorumları tek yerde görmenize yardımcı olur.',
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
    breadcrumb: { label: 'Breadcrumb', home: 'Home', solutions: 'Solutions', current: 'Google profile check' },
    eyebrow: 'Free tool',
    h1: 'Free Google Business Profile check',
    lead: 'Type your business name and see your Google rating, review count and the details missing from your profile right away. No account needed.',
    facts: ['No sign-up', 'Free', 'Your search is not stored'],
    toolLabel: 'Google profile check',
    how: {
      eyebrow: 'How it works',
      title: 'How to check your Google profile in three steps',
      lead: 'The tool reads what is publicly shown on Google Maps. You don’t sign in with your Google account.',
      steps: [
        { title: 'Search for your business', body: 'Type your business name and area. Matching Google Maps listings appear.' },
        { title: 'Pick your listing', body: 'Choose your own business from the list. If you have several branches, check the address to find the right one.' },
        { title: 'Read the report', body: 'See your rating, review count and the state of six profile basics. Each missing item says what to do next. Your Google review link is under the report.' },
      ],
    },
    checks: {
      eyebrow: 'What we check',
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
      eyebrow: 'Next',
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
      eyebrow: 'FAQ',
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
          a: 'No. The business owner edits the profile details in Google Business Profile. Buaze helps you keep an eye on your profile, collect customer ratings with a QR code and see reviews in one place.',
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

const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F24E] focus-visible:ring-offset-2';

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
  const url = solutionUrl(locale, SLUG);
  const inLanguage = locale === 'tr' ? 'tr-TR' : 'en-US';

  const howTo = buildHowToSchema({
    locale,
    name: copy.how.title,
    description: copy.how.lead,
    url,
    steps: copy.how.steps.map((step) => ({ name: step.title, text: step.body })),
  });
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      '@id': `${url}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: copy.breadcrumb.home, item: `${SITE_URL}/${locale}` },
        { '@type': 'ListItem', position: 2, name: copy.breadcrumb.solutions, item: `${SITE_URL}/${locale}/solutions` },
        { '@type': 'ListItem', position: 3, name: copy.breadcrumb.current, item: url },
      ],
    },
    ...(howTo ? [howTo] : []),
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      '@id': `${url}#faq`,
      inLanguage,
      mainEntity: copy.faq.items.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: { '@type': 'Answer', text: item.a },
      })),
    },
  ];

  return (
    <FeaturePageShell locale={locale} jsonLd={jsonLd}>
      {/* 1 · Hero */}
      <section aria-labelledby="gpc-title" className="bg-white pb-8 pt-10 sm:pb-10 sm:pt-16">
        <div className={FEATURE_CONTAINER}>
          <nav aria-label={copy.breadcrumb.label} className="text-[13px] text-[#737373]">
            <ol className="flex flex-wrap items-center gap-1.5">
              <li>
                <Link href={base} className={`-my-3 inline-flex min-h-[44px] items-center rounded-sm hover:text-[#0A0A0A] ${FOCUS}`}>
                  {copy.breadcrumb.home}
                </Link>
              </li>
              <li aria-hidden="true">
                <ChevronRight size={12} className="text-[#A3A3A3]" />
              </li>
              <li>
                <Link
                  href={`${base}/solutions`}
                  className={`-my-3 inline-flex min-h-[44px] items-center rounded-sm hover:text-[#0A0A0A] ${FOCUS}`}
                >
                  {copy.breadcrumb.solutions}
                </Link>
              </li>
              <li aria-hidden="true">
                <ChevronRight size={12} className="text-[#A3A3A3]" />
              </li>
              <li>
                <span aria-current="page" className="font-medium text-[#0A0A0A]">
                  {copy.breadcrumb.current}
                </span>
              </li>
            </ol>
          </nav>

          <div className="mt-8 max-w-[900px] lg:mt-10">
            <p className="pulse-eyebrow text-[#737373]">{copy.eyebrow}</p>
            <h1
              id="gpc-title"
              className="mt-5 text-balance text-[38px] leading-[1.06] tracking-[-0.03em] text-[#0A0A0A] sm:text-[56px] md:text-[52px] lg:text-[60px]"
            >
              {copy.h1}
            </h1>
            <p className="mt-6 max-w-[640px] text-pretty text-[16px] leading-[1.6] text-[#525252] sm:text-[18px]">
              {copy.lead}
            </p>
            <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-[14px] font-medium text-[#1A1A1A]">
              {copy.facts.map((fact) => (
                <li key={fact} className="inline-flex items-center gap-2">
                  <Check size={16} aria-hidden="true" className="text-[#0A0A0A]" strokeWidth={2.5} />
                  {fact}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 2 · The tool */}
      <section aria-label={copy.toolLabel} className="bg-white pb-[60px] pt-6 sm:pb-24 sm:pt-8">
        <div className={FEATURE_CONTAINER}>
          <GoogleProfileCheck locale={locale} />
        </div>
      </section>

      {/* 3 · How it works (steps feed the HowTo JSON-LD) */}
      <section aria-labelledby="gpc-how-title" className={`bg-[#FAFAFA] ${FEATURE_SECTION_Y}`}>
        <div className={FEATURE_CONTAINER}>
          <FeatureSectionHeading id="gpc-how-title" eyebrow={copy.how.eyebrow} title={copy.how.title} lead={copy.how.lead} />
          <ol className="mt-12 grid grid-cols-1 gap-4 sm:mt-14 sm:grid-cols-3 sm:gap-6">
            {copy.how.steps.map((step, i) => (
              <li key={step.title} id={`step-${i + 1}`} className={`${FEATURE_CARD} scroll-mt-28`}>
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0A0A0A] font-mono text-[14px] font-semibold text-[#C6F24E]"
                >
                  {i + 1}
                </span>
                <h3 className="mt-5 text-[19px] leading-[1.3] text-[#0A0A0A]">{step.title}</h3>
                <p className="mt-3 text-[15px] leading-[1.65] text-[#525252]">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 4 · What is checked */}
      <section aria-labelledby="gpc-checks-title" className={`bg-white ${FEATURE_SECTION_Y}`}>
        <div className={FEATURE_CONTAINER}>
          <FeatureSectionHeading
            id="gpc-checks-title"
            eyebrow={copy.checks.eyebrow}
            title={copy.checks.title}
            lead={copy.checks.lead}
          />
          <ul className="mt-12 grid grid-cols-1 gap-4 sm:mt-14 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
            {copy.checks.items.map((item, i) => {
              const Icon = CHECK_ICONS[i % CHECK_ICONS.length];
              return (
                <li key={item.title} className={FEATURE_CARD}>
                  <span
                    aria-hidden="true"
                    className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[#EAF9B8] text-[#0A0A0A]"
                  >
                    <Icon size={20} strokeWidth={2} />
                  </span>
                  <h3 className="mt-5 text-[20px] leading-[1.25] text-[#0A0A0A]">{item.title}</h3>
                  <p className="mt-3 text-[15px] leading-[1.65] text-[#525252]">{item.body}</p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* 5 · After the report */}
      <section aria-labelledby="gpc-next-title" className={`bg-[#FAFAFA] ${FEATURE_SECTION_Y}`}>
        <div className={FEATURE_CONTAINER}>
          <FeatureSectionHeading id="gpc-next-title" eyebrow={copy.next.eyebrow} title={copy.next.title} lead={copy.next.lead} />
          <ol className="mt-12 grid grid-cols-1 gap-4 sm:mt-14 sm:gap-6 lg:grid-cols-3">
            {copy.next.items.map((item) => (
              <li key={item.title} className="rounded-[20px] border border-[#EDEDED] bg-white p-6 sm:p-8">
                <h3 className="text-[20px] leading-[1.25] text-[#0A0A0A]">{item.title}</h3>
                <p className="mt-3 text-[15px] leading-[1.65] text-[#525252]">{item.body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-8">
            <Link href={`${base}/features/google-reviews`} className={FEATURE_TEXT_LINK}>
              {copy.next.link}
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </p>
        </div>
      </section>

      {/* 6 · FAQ (same array as the FAQPage JSON-LD) */}
      <FeatureFaqSection locale={locale} eyebrow={copy.faq.eyebrow} title={copy.faq.title} items={copy.faq.items} />

      {/* 7 · Closing CTA */}
      <FeatureCtaSection locale={locale} title={copy.ctaTitle} />
    </FeaturePageShell>
  );
}
