import type { Metadata } from 'next';
import PaymentResultNotice from '@/components/marketing/PaymentResultNotice';
import Link from 'next/link';
import {
  BarChart3,
  Bell,
  Check,
  Contact,
  Link2,
  QrCode,
  Sparkles,
  Star,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { jsonLdString } from '@/lib/seo/json-ld';
import { SITE_URL } from '@/lib/site';
import { ORGANIZATION_ID, SUPPORT_EMAIL, SUPPORT_HOURS, TRIAL_FACTS } from '@/lib/company-constants';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import PricingPlans from '@/components/marketing/PricingPlans';
import PlanComparisonTable from '@/components/marketing/PlanComparisonTable';
import ModuleAddonsTable from '@/components/marketing/ModuleAddonsTable';
import PageHero from '@/components/marketing/commercial/PageHero';
import SectionHeader from '@/components/marketing/commercial/SectionHeader';
import FaqList, { type FaqEntry } from '@/components/marketing/commercial/FaqList';
import PlatformChips from '@/components/marketing/commercial/PlatformChips';
import CtaBand from '@/components/marketing/commercial/CtaBand';
import { REVIEW_PLATFORM_COUNT } from '@/components/marketing/commercial/review-platforms';
import {
  CONTAINER,
  CONTAINER_NARROW,
  SECTION_Y,
  TEXT_LINK,
} from '@/components/marketing/commercial/styles';
import { getActivePlans, type PublicPlan } from '@/lib/subscription-plans';
import { PLAN_CATALOG, SELF_SERVE_MAX_BUSINESSES } from '@/lib/plan-catalog';
import { FREE_TIER } from '@/lib/free-tier';
import {
  addonPriceOn,
  effectiveMonthlyPrice,
  formatAddonPrice,
  formatMoney,
  inEveryPlan,
  isPerBusinessPlan,
} from '@/lib/plan-offer';
import { moduleAddonPrices, type ModuleAddonRow } from '@/lib/module-addons';
import { getModuleAddonRows } from '@/lib/module-addons-server';
import { moduleName } from '@/lib/module-addon-copy';
import type { Locale } from '@/lib/translations';

// ISR: inherits `revalidate = 3600` from `[locale]/layout.tsx`; admin plan
// saves call revalidatePricing() so price edits show up immediately.

const META = {
  tr: {
    title: 'Fiyatlandırma: ücretsiz Genel paket ve modül fiyatları',
    description:
      'Buaze’de 14 gün tüm modüller açık, sonra ücretsiz Genel paket. Menü, Pulse AI, sadakat kartı gibi modülleri tek tek ekleyin; KDV dahil fiyatlar.',
  },
  en: {
    title: 'Pricing: a free General plan and module prices',
    description:
      'Every Buaze module is on for 14 days, then the free General plan. Add the menu, Pulse AI, the loyalty card and other modules one by one.',
  },
} as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const lang = locale === 'en' ? 'en' : 'tr';
  const { title, description } = META[lang];
  return {
    title,
    description,
    alternates: {
      canonical: `/${lang}/pricing`,
      languages: { tr: '/tr/pricing', en: '/en/pricing', 'x-default': '/tr/pricing' },
    },
    openGraph: {
      type: 'website',
      siteName: 'Buaze',
      locale: lang === 'tr' ? 'tr_TR' : 'en_US',
      url: `${SITE_URL}/${lang}/pricing`,
      title,
      description,
      images: [
        { url: `/images/open-graph-${lang}.png`, width: 1200, height: 630, alt: title },
      ],
    },
  };
}

/**
 * @param menuEverywhere  the digital menu module is on in every plan (the
 *   catalog default); the hero sentence and the "in every plan" card follow it.
 */
function buildCopy(locale: 'tr' | 'en', menuEverywhere: boolean) {
  if (locale === 'tr') {
    return {
      eyebrow: 'Fiyatlandırma',
      title: 'Fiyatlar: ücretsiz Genel paket, modüller tek tek',
      lead: `14 gün tüm modüller açık. Deneme bitince hesabınız ücretsiz Genel pakette devam eder${
        menuEverywhere ? '; QR menü dahil' : ''
      }; istediğiniz modülü tek tek ekler, yalnız kullandığınız için ödersiniz. Franchise yapıları için fiyatı görüşmede belirleriz. Fiyatlar Türk lirasıdır ve KDV dahildir; yıllık ödemede iki ay ücretsizdir.`,
      ticks: TRIAL_FACTS.tr,
      empty: {
        title: 'Paketler şu anda güncelleniyor',
        body: 'Güncel fiyatları kısa süre içinde burada göreceksiniz. Bu arada 14 günlük ücretsiz denemeyi başlatabilir ya da fiyatlar için bize yazabilirsiniz.',
        trial: '14 gün ücretsiz deneyin',
        contact: 'Bize yazın',
      },
      paymentNote:
        'Kartla ödemeden önce ücretsiz hesabınızı açın ve giriş yapın; ödeme PayNKolay’ın güvenli kart sayfasında, Türk lirası olarak alınır. Her ödeme seçtiğiniz modüller ve ek işletmeler için bir ay ya da bir yıl açar; kartınızdan otomatik çekim yapılmaz, dönem bitmeden panelden uzatırsınız.',
      included: {
        eyebrow: 'Genel pakette',
        title: 'Ücretsiz Genel pakette olanlar',
        lead: 'Deneme bitince de, hiçbir modül eklemeseniz de aşağıdaki özellikler hesabınızda açıktır.',
        items: [
          {
            icon: QrCode,
            title: 'QR geri bildirim akışı',
            body: 'İstediğiniz kadar QR kod oluşturun, masa veya oda etiketi ekleyin. Yorum sayfasının hangi puanda açılacağını siz seçersiniz: 4 ya da 5 yıldız.',
            href: '/how-it-works',
          },
          {
            icon: Link2,
            title: 'Google yorum bağlantısı',
            body: `Google yorum sayfanızın bağlantısı her gün otomatik kontrol edilir. Yemeksepeti’nden Booking.com’a diğer ${REVIEW_PLATFORM_COUNT - 1} platformu modül olarak eklersiniz.`,
            href: '/integrations',
          },
          {
            icon: Sparkles,
            title: 'Geri bildirim kutusu ve yanıt şablonları',
            body: 'Düşük puanlı geri bildirimleri tek kutuda görür, müşteriye e-postayla yanıt verirsiniz. Sık kullandığınız yanıtları şablon olarak kaydedersiniz.',
            href: '/features/review-management',
          },
          {
            icon: Bell,
            title: 'E-posta uyarısı ve haftalık özet',
            body: '1–3 yıldızlık her geri bildirimde size anında e-posta gelir; telefonunuzda ya da bilgisayarınızda bildirimi de açabilirsiniz. Her pazartesi haftalık özet e-postası gönderilir. Bunlar ücretsiz Genel pakette de vardır.',
            href: '/features/review-management',
          },
          {
            icon: BarChart3,
            title: 'Analitik ve CSV',
            body: '7, 30, 90 günlük ve 12 aylık raporlar; memnun ile memnun olmayan müşteri oranı ve gün-saat dağılımı. Geri bildirimleri ve raporları CSV olarak indirebilirsiniz.',
            href: '/features/analytics-reports',
          },
          {
            icon: Users,
            title: 'Ekip yönetimi',
            body: 'Ekibinizi yönetici, personel ya da görüntüleyici rolüyle davet edin.',
            href: '/features',
          },
          {
            icon: Star,
            title: 'Google profil analizi',
            body: 'İşletmenizi adıyla bulun; Google puanınızı, yorum sayınızı, son yorumları ve 6 maddelik profil kontrol listesini panelde görün.',
            href: '/features/google-reviews',
          },
          {
            icon: Contact,
            title: 'Müşteri listesi',
            body: 'Geri bildirim formunda iletişim bilgisi bırakan müşterileriniz tek listede durur; ziyaret sayısını ve ortalama puanlarını görürsünüz.',
            href: '/features/review-management',
          },
          ...(menuEverywhere
            ? [
                {
                  icon: UtensilsCrossed,
                  title: 'Dijital QR menü',
                  body: 'Hazır menü tasarımını renginize göre ayarlayıp menünüzü panelden hazırlayın; fiyat ve ürün değişikliği kaydettiğiniz anda menüde görünür.',
                  href: '/features/menu',
                },
              ]
            : []),
        ],
      },
      platforms: {
        eyebrow: 'Platform bağlantıları',
        title: `${REVIEW_PLATFORM_COUNT} yorum platformu`,
        lead: 'Müşterinizi bu platformlardaki yorum sayfanıza yönlendirebilirsiniz. Buaze yalnızca bağlantıyı yönetir; yorumlar platformun kendisinde yazılır.',
        more: 'Platform bağlantılarını inceleyin',
      },
      faq: {
        eyebrow: 'Sık sorulan sorular',
        title: 'Fiyatlandırma hakkında sorular',
        related: 'İlgili belgeler',
        refund: 'İade ve İptal Politikası',
        dpa: 'Veri İşleyici Sözleşmesi',
        privacy: 'Gizlilik Politikası',
        privacyHref: '/gizlilik',
      },
      cta: {
        title: 'Önce 14 gün ücretsiz deneyin',
        lead: 'Kredi kartı gerekmez. Sorunuz varsa bize yazın; genellikle bir iş günü içinde yanıt veriyoruz.',
        primary: 'Ücretsiz deneyin',
        secondary: 'Bize yazın',
      },
      breadcrumbHome: 'Ana sayfa',
      breadcrumbSelf: 'Fiyatlandırma',
    };
  }
  return {
    eyebrow: 'Pricing',
    title: 'Pricing: a free General plan, modules one by one',
    lead: `Every module is on for 14 days. When the trial ends your account continues on the free General plan${
      menuEverywhere ? ', QR menu included' : ''
    }; add the modules you want one by one and pay only for those. For franchises and large chains we agree the price in a meeting. Paying yearly gives you two months free.`,
    ticks: TRIAL_FACTS.en,
    empty: {
      title: 'Plans are being updated',
      body: 'Current prices will be back here shortly. In the meantime you can start the 14-day free trial or ask us about pricing.',
      trial: 'Start 14-day free trial',
      contact: 'Contact us',
    },
    paymentNote:
      'Before you pay by card, create your free account and sign in; payment is taken in Turkish lira on PayNKolay’s secure card page. Each payment opens one month or one year; your card is never charged automatically, you extend from the panel before the period ends.',
    included: {
      eyebrow: 'In the General plan',
      title: 'What the free General plan includes',
      lead: 'After the trial, even without adding a module, the following features stay on in your account.',
      items: [
        {
          icon: QrCode,
          title: 'QR feedback flow',
          body: 'Create as many QR codes as you need and add a table or room label. You choose the rating at which the review page opens: 4 or 5 stars.',
          href: '/how-it-works',
        },
        {
          icon: Link2,
          title: 'Google review link',
          body: `Your Google review page link is checked automatically every day. The other ${REVIEW_PLATFORM_COUNT - 1} platforms, from Booking.com to Tripadvisor, are added as a module.`,
          href: '/integrations',
        },
        {
          icon: Sparkles,
          title: 'Feedback inbox and reply templates',
          body: 'See low-rated feedback in one inbox and reply to the customer by e-mail. Save the replies you use often as templates.',
          href: '/features/review-management',
        },
        {
          icon: Bell,
          title: 'E-mail alerts and a weekly summary',
          body: 'Every 1–3 star piece of feedback triggers an instant e-mail, and you can turn on notifications for your phone or computer too. A weekly summary e-mail arrives every Monday. All of this is in the free General plan.',
          href: '/features/review-management',
        },
        {
          icon: BarChart3,
          title: 'Analytics and CSV',
          body: 'Reports for 7, 30 and 90 days and 12 months, the share of happy versus unhappy customers and day-and-hour patterns. Export feedback and reports as CSV.',
          href: '/features/analytics-reports',
        },
        {
          icon: Users,
          title: 'Team management',
          body: 'Invite your team as managers, staff or viewers.',
          href: '/features',
        },
        {
          icon: Star,
          title: 'Google profile check',
          body: 'Find your business by name and see your Google rating, review count, latest reviews and a 6-point profile checklist in the panel.',
          href: '/features/google-reviews',
        },
        {
          icon: Contact,
          title: 'Customer list',
          body: 'Customers who leave their contact details on the feedback form are kept in one list, with their visit count and average rating.',
          href: '/features/review-management',
        },
        ...(menuEverywhere
          ? [
              {
                icon: UtensilsCrossed,
                title: 'Digital QR menu',
                body: 'Set the ready-made menu design to your colour and build your menu in the panel; price and item changes show on the menu as soon as you save.',
                href: '/features/menu',
              },
            ]
          : []),
      ],
    },
    platforms: {
      eyebrow: 'Platform links',
      title: `${REVIEW_PLATFORM_COUNT} review platforms`,
      lead: 'You can send customers to your review page on any of these platforms. Buaze only manages the link; reviews are written on the platform itself.',
      more: 'See platform links',
    },
    faq: {
      eyebrow: 'Frequently asked questions',
      title: 'Questions about pricing',
      related: 'Related documents',
      refund: 'Refund and Cancellation Policy',
      dpa: 'Data Processing Agreement',
      privacy: 'Privacy Policy',
      privacyHref: '/privacy',
    },
    cta: {
      title: 'Try it free for 14 days first',
      lead: 'No credit card required. If you have a question, write to us; we usually reply within one business day.',
      primary: 'Start free trial',
      secondary: 'Contact us',
    },
    breadcrumbHome: 'Home',
    breadcrumbSelf: 'Pricing',
  };
}

/** "Paketler arasındaki fark ne?" from the catalog (src/lib/plan-catalog.ts). */
function planDifferenceAnswer(locale: 'tr' | 'en'): string {
  const [genel, scale] = (['genel', 'scale'] as const).map((key) => PLAN_CATALOG.find((p) => p.key === key)!);
  const n = SELF_SERVE_MAX_BUSINESSES;
  if (locale === 'tr') {
    return `${genel.nameTr} paketi ücretsizdir: QR geri bildirim, Google yorum sayfasına yönlendirme, uyarılar, e-postayla yanıt, analitik ve müşteri listesi. Dijital QR menü, Pulse AI yanıt taslakları, yapay zekâ içgörüleri, anketler, dijital sadakat kartı ve diğer ${REVIEW_PLATFORM_COUNT - 1} yorum platformu ayrı modüllerdir; her birini aylık ücretle tek tek eklersiniz ve eklediğiniz modül tüm işletmelerinizde açılır. Bir işletme ücretsizdir, ek işletmeler aylık ücretlidir ve ${n} işletmeye kadar kartla ödenir. ${scale.nameTr} paketi tüm modülleri, sınırsız şubeyi, Google yorumlarına panelden yanıtı (Google erişimi açıldığında) ve birebir kurulum desteğini kapsar; fiyatı görüşmede şube sayınıza göre belirlenir. 14 günlük denemede Google yorumlarına panelden yanıt dışındaki tüm modüller açıktır.`;
  }
  return `${genel.nameEn} is free: QR feedback, links to your Google review page, alerts, e-mail replies, analytics and the customer list. The digital QR menu, Pulse AI reply drafts, AI insights, surveys, the digital loyalty card and the other ${REVIEW_PLATFORM_COUNT - 1} review platforms are separate modules; you add each one for a monthly price, and a module you add turns on for all your businesses. One business is free; extra businesses have a monthly price and can be paid by card for up to ${n} businesses. ${scale.nameEn} includes every module, unlimited branches, replying to Google reviews from the panel (once Google opens access) and one-to-one onboarding; its price is agreed in a meeting, based on your branches. During the 14-day trial every module is on except replying to Google reviews from the panel.`;
}

/**
 * "Pakete işletme ekleyebilir miyim?" from the live plans, in the page's
 * currency (the same numbers the plan cards show). Per-business plans
 * (CLAUDE.md §15.2: each further business costs the plan price) get one
 * sentence; a plan whose extra business costs something else is listed with
 * its price. The contact-sales plan (Franchise) is named for larger chains.
 * Null when no plan has an extra-business add-on.
 */
function extraBusinessAnswer(plans: PublicPlan[], locale: 'tr' | 'en'): string | null {
  const offers = plans.flatMap((p) => {
    const offer = p.extraBusiness;
    const unit = offer ? (p.tryPrices ? offer.tryMonthly : offer.usdMonthly) : null;
    if (p.contactSales || !offer || unit == null || unit <= 0 || p.maxBusinesses == null) return [];
    return [
      {
        plan: p,
        total: p.maxBusinesses + offer.max,
        perBusiness: p.maxBusinesses === 1 && unit === effectiveMonthlyPrice(p),
        price: formatMoney(unit, p.tryPrices ? 'TRY' : 'USD', locale),
      },
    ];
  });
  if (offers.length === 0) return null;
  const contact = plans.find((p) => p.contactSales);
  const tail =
    locale === 'tr'
      ? `Yıllık ödemede her işletme 10 ayın fiyatıdır. İşletme sayısını paket kartında ya da Hesabım → Plan ve faturalama bölümünde seçersiniz.${
          contact ? ` Daha fazla şube ya da franchise yapısı için ${contact.name} paketi görüşmesi planlayın.` : ''
        }`
      : `With yearly payment each business costs the price of 10 months. Choose the number of businesses on the plan card or under Account → Plan & billing.${
          contact ? ` For more branches or a franchise, book a ${contact.name} meeting.` : ''
        }`;
  const parts = offers.map((o) =>
    o.plan.freeBase && o.plan.maxBusinesses === 1
      ? locale === 'tr'
        ? `${o.plan.name}: bir işletme ücretsiz, her ek işletme ${o.price}/ay, ${o.total} işletmeye kadar`
        : `${o.plan.name}: one business free, ${o.price}/mo for each extra business, up to ${o.total} businesses`
      : o.perBusiness
      ? locale === 'tr'
        ? `${o.plan.name}: işletme başına ${o.price}/ay, ${o.total} işletmeye kadar`
        : `${o.plan.name}: ${o.price}/mo per business, up to ${o.total} businesses`
      : locale === 'tr'
        ? `${o.plan.name}: her ek işletme ${o.price}/ay, ${o.total} işletmeye kadar`
        : `${o.plan.name}: ${o.price}/mo for each extra business, up to ${o.total} businesses`,
  );
  return locale === 'tr'
    ? `Evet. İşletme ekleyebilirsiniz (${parts.join('; ')}). ${tail}`
    : `Yes. You can add businesses (${parts.join('; ')}). ${tail}`;
}

/**
 * "Modülleri ayrı satın alabilir miyim?" from the add-on prices (CLAUDE.md
 * §5.2, §15.2): the modules not in every plan that are sold on their own.
 * Null when none is sold.
 */
function moduleAddonAnswer(plans: PublicPlan[], rows: readonly ModuleAddonRow[], locale: 'tr' | 'en'): string | null {
  if (plans.length === 0) return null;
  // Only modules a plan can really sell (card-paid, deciding its modules, not
  // including it), the same rule as the comparison table and add-on section.
  const prices = moduleAddonPrices(rows);
  const sold = prices.filter((m) => plans.some((p) => addonPriceOn(p, m.key, prices) != null));
  if (sold.length === 0) return null;
  const list = sold.map((m) => `${moduleName(m.key, locale)} ${formatAddonPrice(m, locale)}`).join(', ');
  return locale === 'tr'
    ? `Evet. Modüller tek tek satılır: ${list} (aylık, KDV dahil). Eklediğiniz modül tüm işletmelerinizde açılır. 14 günlük denemede hepsi açıktır; deneme bitince ücretsiz Genel pakette devam edersiniz ve yalnız eklediğiniz modüller için ödersiniz. Modülü Genel paket kartında seçip kartla ödersiniz; panelde Modüller sayfasından ya da Hesabım → Plan ve faturalama bölümünden de eklersiniz. Dönem sürerken modül eklemek yeni bir ödeme dönemi başlatır ve kullanmadığınız günlerin değeri yeni döneme eklenir. Yıllık ödemede modül 10 ayın fiyatıdır.`
    : `Yes. Modules are sold one by one: ${list} (per month). A module you add turns on for all your businesses. They are all on during the 14-day trial; after it you continue on the free General plan and pay only for the modules you add. Pick a module on the General plan card and pay by card; in the panel you can also add it from the Modules page or under Account → Plan & billing. Adding a module while a period is running starts a new payment period and the value of the days you have not used carries over to it. With yearly payment a module costs the price of 10 months.`;
}

/** ["Tek işletme", "Analitik raporlar"] → "Tek işletme, analitik raporlar". */
function featureSentence(items: readonly string[], locale: 'tr' | 'en'): string {
  const lower = locale === 'tr' ? 'tr-TR' : 'en-US';
  return items
    .map((item, i) => (i === 0 ? item : `${item.charAt(0).toLocaleLowerCase(lower)}${item.slice(1)}`))
    .join(', ');
}

function buildFaqs(locale: 'tr' | 'en', plans: PublicPlan[], addonRows: readonly ModuleAddonRow[]): FaqEntry[] {
  const extras = extraBusinessAnswer(plans, locale);
  const addons = moduleAddonAnswer(plans, addonRows, locale);
  if (locale === 'tr') {
    return [
      {
        q: 'Ücretsiz deneme için kredi kartı gerekiyor mu?',
        a: 'Hayır. Hesabınızı açtığınızda 14 günlük ücretsiz deneme başlar ve kart bilgisi istenmez. Deneme süresince tüm modüller açıktır (Google yorumlarına panelden yanıt hariç). Deneme bittiğinde hesabınız ücretsiz Genel pakette devam eder: işletmeleriniz açık kalır, yorumlar yalnız Google’a yönlendirilir; menü, Pulse AI, sadakat kartı, anketler ve diğer yorum platformları, siz tek tek ekleyene kadar kapanır. Birden çok işletmeniz varsa hepsi açık kalır; yeni işletme eklemek ücretlidir. Verileriniz silinmez.',
      },
      {
        q: 'Ücretsiz Genel pakette neler var?',
        a: `${featureSentence(FREE_TIER.featuresTr, 'tr')}. Dijital menü, Pulse AI, yapay zekâ içgörüleri, anketler, sadakat kartı ve Google dışındaki yorum platformları ayrı modüllerdir; istediğinizi aylık ücretle tek tek eklersiniz.`,
      },
      {
        q: 'Ödemeyi nasıl yapıyorum?',
        a: 'Kartla ödeme Türk lirası olarak, PayNKolay’ın güvenli kart sayfasında alınır (3D Secure). Kart bilgileriniz Buaze’ye ulaşmaz. Faturalarınızı panelde görürsünüz; otomatik çekim yoktur, dönemi panelden uzatırsınız.',
      },
      {
        q: 'Yıllık ödeme yapabilir miyim?',
        a: 'Evet. Fiyat kartında “Yıllık”ı seçip kartla ödeyebilirsiniz; modüller ve ek işletmeler için yıllık ödeme 12 ay yerine 10 ayın fiyatıdır.',
      },
      {
        q: 'Aboneliğimi nasıl bitiririm?',
        a: 'Otomatik çekim olmadığı için iptal etmeniz gerekmez. Dönemi uzatmazsanız, ödediğiniz dönem bitince modülleriniz kapanır ve hesabınız ücretsiz Genel pakette, tüm işletmelerinizle devam eder. Verileriniz silinmez. İade koşulları İade ve İptal Politikası’nda yer alır.',
      },
      ...(extras ? [{ q: 'Pakete işletme ekleyebilir miyim?', a: extras }] : []),
      ...(addons ? [{ q: 'Modülleri ayrı satın alabilir miyim?', a: addons }] : []),
      {
        q: 'Dönem ortasında modül eklersem ya da çıkarırsam ne olur?',
        a: 'Kartla ödediğiniz dönem sürerken modülleri ya da işletme sayısını değiştirirseniz, kullanmadığınız günlerin değeri yeni döneme ek gün olarak eklenir (en çok 365 gün). Aynı seçimi yeniden öderseniz yeni süre mevcut dönemin sonuna eklenir.',
      },
      {
        q: 'Verileri nasıl koruyorsunuz?',
        a: 'Müşteri formlarında KVKK aydınlatma metni ve açık rıza onayı bulunur. Geri bildirim formu kampanya izni istemez; anket ve sadakat kartında kampanya izni ayrı ve işaretsiz bir kutudur. IP adresleri 90 gün sonra anonimleştirilir. Veritabanımız AB’de (Frankfurt) çalışır; bazı alt işleyicilerimiz ABD’dedir ve Veri İşleyici Sözleşmesi’nde listelenir. Pulse AI taslakları için geri bildirim metni yapay zekâ sağlayıcımıza (Anthropic, yedek olarak OpenAI) gönderilir.',
      },
      {
        q: 'Destek nasıl alırım?',
        a: `${SUPPORT_EMAIL} adresine ya da iletişim formuna yazabilirsiniz. ${SUPPORT_HOURS.tr} Yardım merkezinde Türkçe ve İngilizce rehberler bulunur.`,
      },
      {
        q: 'Genel ve Franchise arasındaki fark ne?',
        a: planDifferenceAnswer('tr'),
      },
      {
        q: 'Fiyatlar hangi para biriminde?',
        a: 'Fiyatlar Türk lirasıdır ve KDV dahildir. Kartınızdan bu sayfada yazan tutar alınır; ödeme PayNKolay’ın güvenli kart sayfasında yapılır. İngilizce sayfada fiyatlar bilgi için ABD doları olarak gösterilir.',
      },
    ];
  }
  return [
    {
      q: 'Do I need a credit card for the free trial?',
      a: 'No. Your 14-day free trial starts when you create your account, and no card details are needed. Every module is on during the trial (except replying to Google reviews from the panel). When the trial ends your account continues on the free General plan: your businesses stay open and reviews go to Google only; the menu, Pulse AI, the loyalty card, surveys and other review platforms turn off until you add them one by one. If you have more businesses, they all stay open; adding a new one is paid. Your data is not deleted.',
    },
    {
      q: 'What does the free General plan include?',
      a: `${featureSentence(FREE_TIER.featuresEn, 'en')}. The digital menu, Pulse AI, AI insights, surveys, the loyalty card and review platforms other than Google are separate modules; add the ones you want for a monthly price.`,
    },
    {
      q: 'How do I pay?',
      a: 'Card payments are charged in Turkish lira on PayNKolay’s secure card page (3D Secure). Your card details never reach Buaze. You see your invoices in the panel; there is no automatic charge, you extend the period from the panel.',
    },
    {
      q: 'Can I pay yearly?',
      a: 'Yes. Choose “Yearly” on the price card and pay by card; for modules and extra businesses a year costs the price of 10 months.',
    },
    {
      q: 'How do I end my subscription?',
      a: 'There is no automatic charge, so there is nothing to cancel. If you do not extend, your modules turn off when the period you paid for ends and your account continues on the free General plan with all your businesses. Your data is not deleted. Refund terms are set out in the Refund and Cancellation Policy.',
    },
    ...(extras ? [{ q: 'Can I add businesses to a plan?', a: extras }] : []),
    ...(addons ? [{ q: 'Can I buy modules on their own?', a: addons }] : []),
    {
      q: 'What happens if I add or remove a module in the middle of a period?',
      a: 'If you change your modules or the number of businesses while a card-paid period is running, the value of the days you have not used is added to the new period as extra days (up to 365 days). If you pay for the same choice again, the new period is added to the end of the current one.',
    },
    {
      q: 'How do you protect data?',
      a: 'Customer forms show a KVKK notice and an explicit consent box. The feedback form does not ask for marketing consent; surveys and the loyalty card ask for it in a separate, unticked box. IP addresses are anonymised after 90 days. Our database runs in the EU (Frankfurt); some of our sub-processors are in the US and are listed in the Data Processing Agreement. For Pulse AI drafts, the feedback text is sent to our AI provider (Anthropic, with OpenAI as a backup).',
    },
    {
      q: 'How do I get support?',
      a: `Write to ${SUPPORT_EMAIL} or use the contact form. ${SUPPORT_HOURS.en} The help center has guides in Turkish and English.`,
    },
    {
      q: 'How do General and Franchise differ?',
      a: planDifferenceAnswer('en'),
    },
    {
      q: 'Which currency are prices in?',
      a: 'This page shows prices in US dollars for reference. Your card is charged in Turkish lira, VAT included, and the card page shows the exact amount.',
    },
  ];
}

/**
 * One schema.org Offer per plan: the monthly lira price with VAT (what
 * PayNKolay charges). `tryPlans` are the Turkish projections (they carry
 * `tryPrices`); names follow the page's language. No AggregateRating (§51).
 */
function buildOffers(tryPlans: PublicPlan[], pagePlans: PublicPlan[], url: string, locale: 'tr' | 'en') {
  const names = new Map(pagePlans.map((p) => [p.id, p.name] as const));
  // English page: offers match the visible USD prices; Turkish page: TRY.
  const usd = locale === 'en';
  const currency = usd ? 'USD' : 'TRY';
  return (usd ? pagePlans : tryPlans)
    // Genel is listed as a free offer (price 0); Franchise has no list price.
    .filter((p) => p.freeBase || (usd ? effectiveMonthlyPrice(p) > 0 : p.tryPrices && effectiveMonthlyPrice(p) > 0))
    .map((p) => {
      const price = effectiveMonthlyPrice(p);
      return {
        '@type': 'Offer',
        name: names.get(p.id) ?? p.name,
        price,
        priceCurrency: currency,
        priceSpecification: {
          '@type': 'UnitPriceSpecification',
          price,
          priceCurrency: currency,
          billingDuration: 'P1M',
          // Per-business pricing (CLAUDE.md §15.2): the price is for one business.
          ...(isPerBusinessPlan(p)
            ? {
                unitText: usd ? 'per business per month' : 'işletme başına aylık',
                referenceQuantity: {
                  '@type': 'QuantitativeValue',
                  value: 1,
                  unitText: usd ? 'business' : 'işletme',
                },
              }
            : {}),
          ...(usd ? {} : { valueAddedTaxIncluded: true }),
        },
        url,
        availability: 'https://schema.org/InStock',
      };
    });
}

export default async function PricingPage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: 'tr' | 'en' = rawLocale === 'en' ? 'en' : 'tr';
  const base = `/${locale}`;

  // Plans come from the SubscriptionPlan table (admin /admin/plans). A DB
  // error is NOT swallowed: during ISR regeneration Next keeps serving the
  // last good page instead of caching an empty one for an hour.
  const plans = await getActivePlans(locale);
  // Add-on module prices (falls back to the catalogue defaults on a DB error).
  const addonRows = await getModuleAddonRows();
  const faqs = buildFaqs(locale, plans, addonRows);
  const copy = buildCopy(locale, inEveryPlan(plans, { module: 'menu' }));
  const hasCheckout = plans.some((p) => p.paymentProvider === 'paynkolay' && !!p.checkout);
  // Offers carry the lira price the card is charged (the English page shows USD).
  const tryPlans = locale === 'tr' ? plans : await getActivePlans('tr');

  const pageUrl = `${SITE_URL}/${locale}/pricing`;
  const offers = buildOffers(tryPlans, plans, `${pageUrl}#plans`, locale);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'FAQPage',
        '@id': `${pageUrl}#faq`,
        inLanguage: locale === 'tr' ? 'tr-TR' : 'en-US',
        mainEntity: faqs.map((faq) => ({
          '@type': 'Question',
          name: faq.q,
          acceptedAnswer: { '@type': 'Answer', text: faq.a },
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: copy.breadcrumbHome, item: `${SITE_URL}/${locale}` },
          { '@type': 'ListItem', position: 2, name: copy.breadcrumbSelf, item: pageUrl },
        ],
      },
      ...(offers.length > 0
        ? [
            {
              '@type': 'Service',
              '@id': `${pageUrl}#service`,
              name: 'Buaze',
              serviceType:
                locale === 'tr'
                  ? 'Müşteri geri bildirimi ve yorum yönetimi yazılımı'
                  : 'Customer feedback and review management software',
              provider: { '@id': ORGANIZATION_ID },
              url: pageUrl,
              offers,
            },
          ]
        : []),
    ],
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <MarketingNavbar locale={locale} />
      <main id="main-content">
        <PaymentResultNotice locale={locale} />
        <PageHero
          align="center"
          eyebrow={copy.eyebrow}
          title={copy.title}
          lead={copy.lead}
          note={
            <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2">
              {copy.ticks.map((tick) => (
                <li key={tick} className="flex items-center gap-2 text-[15px] text-[#525252]">
                  <span
                    aria-hidden="true"
                    className="flex h-5 w-5 items-center justify-center rounded-full bg-[#C6F24E] text-[#0A0A0A]"
                  >
                    <Check size={12} strokeWidth={2.75} />
                  </span>
                  {tick}
                </li>
              ))}
            </ul>
          }
        />

        <section id="plans" className="scroll-mt-24 pb-[60px] sm:pb-24">
          <div className={CONTAINER}>
            {plans.length > 0 ? (
              <>
                <PricingPlans locale={locale} plans={plans} addonRows={addonRows} />
                {hasCheckout ? (
                  <p className="mx-auto mt-8 max-w-[720px] text-center text-[14px] leading-[1.6] text-[#737373]">
                    {copy.paymentNote}
                  </p>
                ) : null}
              </>
            ) : (
              <div className="mx-auto max-w-[640px] rounded-[20px] border border-[#EDEDED] bg-[#FAFAFA] p-8 text-center">
                <h2 className="text-[24px] leading-[1.2] text-[#0A0A0A]">{copy.empty.title}</h2>
                <p className="mt-3 text-[15px] leading-[1.6] text-[#525252]">{copy.empty.body}</p>
                <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                  <Link
                    href={`${base}/auth/register`}
                    rel="nofollow"
                    className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#0A0A0A] px-6 text-[15px] font-medium text-white transition-colors hover:bg-[#1A1A1A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F24E] focus-visible:ring-offset-2"
                  >
                    {copy.empty.trial}
                  </Link>
                  <Link
                    href={`${base}/contact`}
                    className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-[#0A0A0A] bg-white px-6 text-[15px] font-medium text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F24E] focus-visible:ring-offset-2"
                  >
                    {copy.empty.contact}
                  </Link>
                </div>
              </div>
            )}
          </div>
        </section>

        <PlanComparisonTable locale={locale} plans={plans} showFree addonRows={addonRows} />

        <ModuleAddonsTable locale={locale} plans={plans} rows={addonRows} />

        <section aria-labelledby="pricing-included-title" className={`bg-[#FAFAFA] ${SECTION_Y}`}>
          <div className={CONTAINER}>
            <SectionHeader
              id="pricing-included-title"
              eyebrow={copy.included.eyebrow}
              title={copy.included.title}
              lead={copy.included.lead}
            />
            <ul className="mt-10 grid grid-cols-1 gap-4 sm:mt-12 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {copy.included.items.map((item) => (
                <li key={item.title} className="flex flex-col rounded-[20px] border border-[#EDEDED] bg-white p-6 sm:p-8">
                  <span
                    aria-hidden="true"
                    className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#EAF9B8] text-[#0A0A0A]"
                  >
                    <item.icon size={20} strokeWidth={1.8} />
                  </span>
                  <h3 className="mt-5 text-[20px] leading-[1.25] text-[#0A0A0A]">
                    <Link
                      href={`${base}${item.href}`}
                      className="rounded-sm decoration-[#C6F24E] decoration-2 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F24E] focus-visible:ring-offset-2"
                    >
                      {item.title}
                    </Link>
                  </h3>
                  <p className="mt-2 flex-1 text-[15px] leading-[1.6] text-[#525252]">{item.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="pricing-platforms-title" className={SECTION_Y}>
          <div className={`${CONTAINER} lg:grid lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-16`}>
            <SectionHeader
              id="pricing-platforms-title"
              eyebrow={copy.platforms.eyebrow}
              title={copy.platforms.title}
              lead={copy.platforms.lead}
            />
            <div className="mt-8 lg:mt-0">
              <PlatformChips />
              <p className="mt-6 text-[15px]">
                <Link href={`${base}/integrations`} className={TEXT_LINK}>
                  {copy.platforms.more}
                </Link>
              </p>
            </div>
          </div>
        </section>

        <section aria-labelledby="pricing-faq-title" className={`border-t border-[#EDEDED] ${SECTION_Y}`}>
          <div className={CONTAINER_NARROW}>
            <SectionHeader id="pricing-faq-title" eyebrow={copy.faq.eyebrow} title={copy.faq.title} />
            <div className="mt-10">
              <FaqList items={faqs} idPrefix="pricing-faq" />
            </div>
            <p className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-[14px] text-[#525252]">
              <span>{copy.faq.related}:</span>
              <Link href={`${base}/iade-iptal-politikasi`} className={TEXT_LINK}>
                {copy.faq.refund}
              </Link>
              <Link href={`${base}/veri-isleyici-sozlesmesi`} className={TEXT_LINK}>
                {copy.faq.dpa}
              </Link>
              <Link href={`${base}${copy.faq.privacyHref}`} className={TEXT_LINK}>
                {copy.faq.privacy}
              </Link>
            </p>
          </div>
        </section>

        <CtaBand
          id="pricing-cta-title"
          title={copy.cta.title}
          lead={copy.cta.lead}
          primary={{ href: `${base}/auth/register`, label: copy.cta.primary, nofollow: true }}
          secondary={{ href: `${base}/contact`, label: copy.cta.secondary }}
        />
      </main>
      <MarketingFooter locale={locale} />
    </div>
  );
}
