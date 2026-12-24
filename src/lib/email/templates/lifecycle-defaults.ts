// Wave B lifecycle email inline defaults — module-level export'ler
// (CLAUDE.md §38.43). Önceden render fn'lerinde local `inlineDefault =
// isTr ? {...} : {...}` blok'unda tutuluyordu; admin mail templates
// editor'a inline default göstermek (DB content boşken) gerektiği için
// dış scope'a taşındı.
//
// Drift guarantee: render fn'leri (qr-not-downloaded.ts, vb.) bu dosyadan
// import eder + admin API GET endpoint'i `LIFECYCLE_INLINE_DEFAULTS` map'i
// üzerinden fallback için aynı obj'ye referans verir → admin'in editor'da
// gördüğü default ile gerçek mail render'ında kullanılan default tek
// source-of-truth.

import type { MailLocale } from '../copy-loader';

export const QR_NOT_DOWNLOADED_DEFAULTS: Record<MailLocale, Record<string, string>> = {
  tr: {
    eyebrow: 'Kurulum hatırlatması',
    title: 'Merhaba ${firstName}, QR kodunuz sizi bekliyor',
    intro:
      '${restaurantName} için kurulum başlattınız ama henüz QR kodunuzu indirmediniz. QR kartınız olmadan müşterileriniz size yorum bırakamaz.',
    why: 'Masaya / kasaya / fişe yerleştirilmiş bir QR kartı, ortalama olarak yorum sayısını anlamlı şekilde artırır. Tek bir indirme yeterli — sonrası baskı + yerleştirme.',
    cta: 'QR kodunuzu indirin',
    footnote:
      'Bu hatırlatma sadece bir kez gönderilir. Kurulumunuzu tamamlamak istiyorsanız panele giriş yaparak kontrol listesine bakabilirsiniz.',
  },
  en: {
    eyebrow: 'Setup reminder',
    title: "Hi ${firstName}, your QR is waiting",
    intro:
      "You started setup for ${restaurantName} but haven't downloaded your QR yet. Without a QR card, your customers can't leave reviews.",
    why: 'A QR placed on a table / counter / receipt meaningfully increases review volume. One download — then print + place.',
    cta: 'Download your QR',
    footnote:
      'This reminder is sent only once. Sign in to the dashboard anytime to check your activation checklist.',
  },
};

export const FIRST_FEEDBACK_TIPS_DEFAULTS: Record<MailLocale, Record<string, string>> = {
  tr: {
    eyebrow: 'İlk yorum rehberi',
    title: 'Merhaba ${firstName}, ilk yorum yolda',
    intro:
      'QR kodunuzu hazırladınız — şimdi onu görünür ve davetkâr hale getirme zamanı. ${restaurantName} için hızlıca uygulayabileceğiniz 3 pratik öneri:',
    tip1Title: '1. Görünürlük: doğru yer',
    tip1Body:
      'QR kartını masada / kasada / paket fişinin altında müşterinin gözüne ilk takılan noktaya yerleştirin. Menü altında görünmez kalan QR çalışmaz.',
    tip2Title: '2. Personel: doğal davet',
    tip2Body:
      'Garson / kasiyer "memnun kaldıysanız QR\'ı taratın" tarzı tek cümlelik doğal bir hatırlatma yapsa, tarama oranı belirgin şekilde artar. Zorlama değil, doğal akış.',
    tip3Title: '3. Görsel mesaj: net çağrı',
    tip3Body:
      'QR kartının üstüne "Deneyiminizi paylaşın" / "Yorumunuz bizim için değerli" gibi tek satır net çağrı yazın. Müşteri ne yapacağını bilirse harekete geçer.',
    cta: 'Panele dönün',
    footnote: 'Bu öneri serisi sadece bir kez gönderilir. İlk yorumunuz geldiğinde panel size bildirir.',
  },
  en: {
    eyebrow: 'First review guide',
    title: 'Hi ${firstName}, your first review is close',
    intro:
      'Your QR is ready — now make it visible and inviting. Three practical tips you can apply for ${restaurantName} today:',
    tip1Title: '1. Visibility: right placement',
    tip1Body:
      'Place the QR on the table / counter / takeaway receipt where the customer notices it first. A QR hidden under the menu does nothing.',
    tip2Title: '2. Staff: natural invitation',
    tip2Body:
      'If a server / cashier mentions "scan the QR if you enjoyed it" as a single natural sentence, scan rate noticeably increases. No pressure, just flow.',
    tip3Title: '3. Visual message: clear call',
    tip3Body:
      'Put a one-line clear prompt on the QR card: "Share your experience" / "Your review matters". Customers act when they know what to do.',
    cta: 'Go to dashboard',
    footnote:
      'These tips are sent only once. Your panel will notify you when the first review arrives.',
  },
};

export const UPGRADE_SUGGESTION_DEFAULTS: Record<MailLocale, Record<string, string>> = {
  tr: {
    eyebrow: 'Paket önerisi',
    title: 'Merhaba ${firstName}, ${restaurantName} büyüyor',
    intro:
      '${restaurantName} için ${feedbackCount} müşteri puanı topladınız. Bu hacimde şu paket işinizi kolaylaştırır:',
    cta: 'Paketi seçin',
    footnote: 'Bu öneri en fazla ayda bir gönderilir. Değişiklik istemezseniz bir şey yapmanız gerekmez.',
  },
  en: {
    eyebrow: 'Plan suggestion',
    title: 'Hi ${firstName}, ${restaurantName} is growing',
    intro:
      "You've collected ${feedbackCount} customer ratings for ${restaurantName}. At this volume, this plan makes the work easier:",
    cta: 'Choose the plan',
    footnote:
      'We send this suggestion at most once a month. If you do not want to change, you do not need to do anything.',
  },
};

// "Denemeniz bitmek üzere" — what happens without a payment is rendered in code
// (afterLapseSentence), so it always names the modules that really turn off.
export const TRIAL_ENDING_DEFAULTS: Record<MailLocale, Record<string, string>> = {
  tr: {
    headerEyebrow: 'Faturalandırma · Hatırlatma',
    eyebrow: 'Denemede ${daysLeft} gün kaldı',
    titleA: 'Denemeniz bitmek üzere',
    titleB: 'Paketinizi seçin, kaldığınız yerden devam edin',
    usageEyebrow: 'Deneme sürenizde',
    statReviews: 'müşteri puanı',
    statAvg: 'ortalama puan',
    statAi: 'Pulse AI yanıtı',
    plansEyebrow: 'Paketler',
    featuredBadge: 'Denemedeki her şey açık kalır',
    carryNote:
      'Şimdi öderseniz kalan deneme günleriniz kaybolmaz: açık özellikler deneme sonuna kadar açık kalır, paketinizin dönemi deneme bitince başlar.',
    paymentNote: 'Kartla ödeme TL ile yapılır. Her ödeme bir ay ya da bir yıl açar, otomatik çekim yoktur.',
    cta: 'Paketinizi seçin',
    comparisonLink: 'Paketleri karşılaştırın',
  },
  en: {
    headerEyebrow: 'Billing · Reminder',
    eyebrow: '${daysLeft} days left in your trial',
    titleA: 'Your trial is almost over',
    titleB: 'Choose your plan and carry on where you left off',
    usageEyebrow: 'During your trial',
    statReviews: 'customer ratings',
    statAvg: 'average rating',
    statAi: 'Pulse AI replies',
    plansEyebrow: 'Plans',
    featuredBadge: 'Everything from your trial stays on',
    carryNote:
      'Pay now and you keep your remaining trial days: what is on stays on until the trial ends, and your plan period starts then.',
    paymentNote:
      'Card payments are made in Turkish lira. Each payment covers one month or one year; there is no automatic charge.',
    cta: 'Choose your plan',
    comparisonLink: 'Compare plans',
  },
};

// "Paket süreniz doluyor" — card periods are one month or one year and are
// never charged automatically (CLAUDE.md §44): the owner gets this about a
// week and one day before the paid period ends. The sentences about the
// absence of automatic charges and about what happens after the period ends
// are rendered in code (not editable here) so they always match the product.
export const PLAN_ENDING_REMINDER_DEFAULTS: Record<MailLocale, Record<string, string>> = {
  tr: {
    eyebrow7: 'Paket hatırlatması',
    eyebrow1: 'Paketiniz bitiyor',
    title: 'Merhaba ${firstName}, paketinizin bitmesine ${daysLeft} kaldı',
    intro:
      '${planName} paketinizin süresi ${date} tarihinde doluyor. Kesintisiz devam etmek için süreyi bitmeden uzatın.',
    labelPlan: 'Paket',
    labelCycle: 'Ödeme dönemi',
    cycleMonthly: 'Aylık',
    cycleYearly: 'Yıllık',
    labelPeriodEnd: 'Dönem sonu',
    labelDaysLeft: 'Kalan süre',
    cta: 'Süreyi uzat',
    footnote:
      'Bu hatırlatmayı her ödeme dönemi için en fazla iki kez göndeririz: bitişe yaklaşık bir hafta ve bir gün kala.',
  },
  en: {
    eyebrow7: 'Plan reminder',
    eyebrow1: 'Your plan ends soon',
    title: 'Hi ${firstName}, your plan ends in ${daysLeft}',
    intro:
      'Your ${planName} plan ends on ${date}. Extend it before it ends to keep going without a gap.',
    labelPlan: 'Plan',
    labelCycle: 'Billing period',
    cycleMonthly: 'Monthly',
    cycleYearly: 'Yearly',
    labelPeriodEnd: 'Period end',
    labelDaysLeft: 'Time left',
    cta: 'Extend your plan',
    footnote:
      'We send this reminder at most twice per billing period: about a week and one day before it ends.',
  },
};

// "Hesabınız açık kalıyor" — sent once when a lapsed
// owner moves to free use (CLAUDE.md §15.2, src/lib/free-tier-server.ts).
// The included / turned-off lists are rendered in code from the product
// facts (FREE_TIER and the modules that were on), not from this copy.
export const FREE_PLAN_STARTED_DEFAULTS: Record<MailLocale, Record<string, string>> = {
  tr: {
    eyebrow: 'Ücretsiz kullanım',
    title: 'Merhaba ${firstName}, hesabınız açık kalıyor',
    introTrial: 'Deneme süreniz sona erdi. Hesabınız kapanmadı; ücretsiz kullanımla devam ediyor. İstediğiniz zaman paket seçebilirsiniz.',
    introPlan: 'Ödediğiniz dönem sona erdi. Hesabınız kapanmadı; ücretsiz kullanımla devam ediyor. İstediğiniz zaman paket seçebilirsiniz.',
    includedTitle: 'Açık kalanlar',
    offTitle: 'Kapananlar',
    dataNote:
      'Verileriniz silinmez. Paket seçtiğinizde içindeki özellikler yeniden açılır; menünüzü müşterilere yeniden göstermek için menü sayfasından yayına almanız yeterli.',
    cta: 'Paketleri görün',
    footnote: 'Bu e-postayı hesabınız ücretsiz kullanıma geçtiğinde bir kez göndeririz.',
  },
  en: {
    eyebrow: 'Free use',
    title: 'Hi ${firstName}, your account stays open',
    introTrial: 'Your trial has ended. Your account is not closed; it continues with free use. You can choose a plan whenever you want.',
    introPlan: 'Your paid period has ended. Your account is not closed; it continues with free use. You can choose a plan whenever you want.',
    includedTitle: 'What stays on',
    offTitle: 'What turned off',
    dataNote:
      'Your data is not deleted. When you choose a plan, what it includes turns back on; to show your menu to customers again, publish it from the menu page.',
    cta: 'See plans',
    footnote: 'We send this e-mail once, when your account moves to free use.',
  },
};

// Lookup map — admin API GET endpoint'i bunu kullanarak DB content boş veya
// row yoksa inline default'ı fallback olarak döner. SUPPORTED_MAIL_KEYS'teki
// lifecycle key'leri ile birebir eşleşmeli.
export const LIFECYCLE_INLINE_DEFAULTS: Record<
  string,
  Record<MailLocale, Record<string, string>>
> = {
  'qr-not-downloaded': QR_NOT_DOWNLOADED_DEFAULTS,
  'first-feedback-tips': FIRST_FEEDBACK_TIPS_DEFAULTS,
  'upgrade-suggestion': UPGRADE_SUGGESTION_DEFAULTS,
  'trial-ending': TRIAL_ENDING_DEFAULTS,
  'plan-ending-reminder': PLAN_ENDING_REMINDER_DEFAULTS,
  'free-plan-started': FREE_PLAN_STARTED_DEFAULTS,
};
