import type { BillingLocale } from './billing-format';

/**
 * TR / EN strings of the saved-card surfaces (billing spec §13.1): the owner
 * panel, the review page, the hand-off page and the result page. Pure data,
 * shared by server and client code. Placeholders are `{name}`; `billingText`
 * fills them. Copy follows the Pulse voice: calm, exact, no emoji; formal
 * "siz" in Turkish. Company names are never written here (CLAUDE.md §47): the
 * brand is "Buaze", the payment institution is PayNKolay.
 */

type Copy = { tr: string; en: string };

export const BILLING_COPY = {
  // ── Payment method card (§12.2) ──
  'pm.eyebrow': { tr: 'ÖDEME YÖNTEMİ', en: 'PAYMENT METHOD' },
  'pm.meta': { tr: "PayNKolay'da saklanır. Kart numaranız Buaze'ye ulaşmaz.", en: 'Stored by PayNKolay. Your card number never reaches Buaze.' },
  'pm.expires': { tr: 'Son kullanma {mm}/{yy}', en: 'Expires {mm}/{yy}' },
  'pm.expired': { tr: 'Süresi doldu', en: 'Expired' },
  'pm.expiresSoon': { tr: 'Kartınızın süresi bir sonraki yenilemeden önce doluyor.', en: 'Your card expires before the next renewal.' },
  'pm.replace': { tr: 'Kartı değiştir', en: 'Replace card' },
  'pm.refresh': { tr: 'Kartı yenile', en: 'Refresh card' },
  'pm.remove': { tr: 'Kartı kaldır', en: 'Remove card' },
  'pm.more': { tr: 'Kart için diğer işlemler', en: 'More card actions' },
  'pm.removeTitle': { tr: 'Kayıtlı kart kaldırılsın mı?', en: 'Remove saved card?' },
  'pm.removeBodyAuto': {
    tr: 'Kart PayNKolay\'dan silinir ve otomatik yenileme kapanır. Planınız {date} tarihine kadar açık kalır.',
    en: 'The card is deleted at PayNKolay and auto-renew turns off. Your plan stays active until {date}.',
  },
  'pm.removeBody': {
    tr: "Kart PayNKolay'dan silinir. Sonraki ödemede kart bilgilerinizi yeniden girersiniz.",
    en: "The card is deleted at PayNKolay. You'll enter your card again next time you pay.",
  },
  'pm.removeConfirm': { tr: 'Kartı kaldır', en: 'Remove card' },
  'pm.cancel': { tr: 'Vazgeç', en: 'Cancel' },
  'pm.removed': { tr: 'Kart kaldırıldı.', en: 'Card removed.' },
  'pm.removeFailed': {
    tr: 'Kart PayNKolay\'da hâlâ görünüyor; silme doğrulanamadı. Birazdan tekrar deneyin.',
    en: 'PayNKolay still lists the card; the deletion could not be confirmed. Try again shortly.',
  },
  'pm.removeError': { tr: 'Kart kaldırılamadı. Tekrar deneyin.', en: "The card couldn't be removed. Try again." },
  'pm.removeNotListed': {
    tr: 'PayNKolay bu kartı şu an listelemedi; kart kaldırılmadı. Birazdan tekrar deneyin.',
    en: "PayNKolay didn't list this card just now; nothing was removed. Try again shortly.",
  },
  'pm.refreshed': { tr: 'Kart bilgisi PayNKolay\'dan yenilendi.', en: 'Card details refreshed from PayNKolay.' },
  'pm.refreshError': {
    tr: "PayNKolay'a şu an ulaşılamadı; son bilinen kart gösteriliyor.",
    en: "PayNKolay couldn't be reached; showing the last known card.",
  },
  'pm.loadError': { tr: 'Ödeme yöntemi yüklenemedi.', en: "The payment method couldn't be loaded." },
  'pm.retry': { tr: 'Tekrar dene', en: 'Try again' },
  'pm.empty': { tr: 'Kayıtlı kart yok', en: 'No saved card' },
  'pm.emptyBody': {
    tr: "Kartınız bir ödeme sırasında, PayNKolay'ın güvenli sayfasında kaydedilir.",
    en: "Your card is saved during a payment, on PayNKolay's secure page.",
  },
  'pm.add': { tr: 'Ödeyip kartı kaydet', en: 'Pay and save card' },
  'pm.pay': { tr: 'Öde', en: 'Pay' },
  'pm.teamOnly': { tr: 'Ödeme yöntemini yalnız hesap sahibi görür ve yönetir.', en: 'Only the account owner can see and manage the payment method.' },
  'pm.impersonating': {
    tr: 'Destek oturumunda kart ve yenileme ayarları değiştirilemez.',
    en: "Card and renewal settings can't be changed during a support session.",
  },
  'pm.other': { tr: 'Doğrulanmamış kart •••• {last4}', en: 'Unverified card •••• {last4}' },
  'pm.otherNoDigits': { tr: 'Doğrulanmamış kart', en: 'Unverified card' },
  'pm.otherHint': {
    tr: 'Bu kart otomatik yenilemede kullanılmaz. İstemiyorsanız kaldırın.',
    en: "This card is never used for auto-renew. Remove it if you don't want it.",
  },
  'pm.otherRemove': { tr: 'Kaldır', en: 'Remove' },
  'pm.previous': { tr: 'Önceki kart •••• {last4}', en: 'Previous card •••• {last4}' },
  'pm.previousNoDigits': { tr: 'Önceki kart', en: 'Previous card' },
  'pm.previousHint': {
    tr: 'Yeni kartınız kaydedildi; bu kart PayNKolay\'dan silinmeyi bekliyor. Hemen kaldırabilirsiniz.',
    en: 'Your new card is saved; this one is waiting to be deleted at PayNKolay. You can remove it now.',
  },
  'pm.saveLater': {
    tr: 'Kart kaydı, hesabınız doğrulandıktan 24 saat sonra açılır.',
    en: 'Saving a card becomes available 24 hours after your account is verified.',
  },
  'pm.legacyManual': { tr: 'Admin tarafından yönetilir', en: 'Managed by admin' },
  'pm.legacyNone': { tr: 'Henüz ödeme yöntemi eklenmedi.', en: 'No payment method on file.' },

  // ── Plan hero (§12.1) ──
  'hero.currentPlan': { tr: 'Mevcut paket', en: 'Current plan' },
  'hero.payNow': { tr: 'Şimdi öde', en: 'Pay now' },
  'hero.changePlan': { tr: 'Paketi değiştir', en: 'Change plan' },
  'hero.extend': { tr: 'Süreyi uzat', en: 'Extend period' },
  'hero.upgrade': { tr: 'Paketi yükselt', en: 'Upgrade plan' },
  'hero.autoOff': {
    tr: 'Otomatik çekim yok. Her ödeme bir dönem açar; süre bitmeden uzatabilirsiniz.',
    en: 'No automatic charge. Each payment opens one period; extend before it ends.',
  },
  'hero.pickPlan': {
    tr: 'Paketinizi seçin, PayNKolay güvenli ödeme sayfasına geçin.',
    en: 'Pick a plan and continue to the secure PayNKolay page.',
  },
  'hero.trialPick': {
    tr: 'Deneme bitmeden paketinizi seçin; verileriniz ve QR kodlarınız aynı kalır.',
    en: 'Pick a plan before the trial ends; your data and QR codes stay the same.',
  },
  'hero.statusActive': { tr: 'Aktif', en: 'Active' },
  'hero.statusPastDue': { tr: 'Ödeme bekliyor', en: 'Payment past due' },
  'hero.statusCanceled': { tr: 'İptal edildi', en: 'Canceled' },
  'hero.statusExpired': { tr: 'Süresi doldu', en: 'Expired' },
  'hero.trialDays': { tr: 'Deneme, {days} gün kaldı', en: 'Trial, {days} days left' },
  'hero.trialOneDay': { tr: 'Deneme, 1 gün kaldı', en: 'Trial, 1 day left' },
  'hero.trialToday': { tr: 'Deneme, bugün bitiyor', en: 'Trial, ends today' },
  'hero.periodEnd': { tr: 'Süre bitişi: {date}', en: 'Period ends: {date}' },
  'hero.nextBill': { tr: 'Bir sonraki fatura: {date}', en: 'Next bill: {date}' },
  'hero.noRenewal': { tr: 'Bitiş tarihi yok', en: 'No renewal scheduled' },
  'price.perMonth': { tr: '/ ay', en: '/ mo' },
  'price.perYear': { tr: '/ yıl', en: '/ yr' },

  // ── Usage row ──
  'usage.businesses': { tr: 'İşletme', en: 'Businesses' },
  'usage.team': { tr: 'Ekip üyesi', en: 'Team members' },

  // ── Renewal notices (§12.1 RenewalNotice) ──
  'notice.pastDue': {
    tr: 'Ödemeniz alınamadı. Erişiminiz {grace} tarihine kadar sürer.',
    en: "We couldn't take your payment. You keep access until {grace}.",
  },
  'notice.needsAction': {
    tr: 'Bu dönemin yenilemesi tamamlanmadı. Planınızın kesilmemesi için {grace} tarihine kadar ödeyin.',
    en: "This period hasn't been renewed. Pay by {grace} to keep your plan.",
  },
  'notice.reminder': { tr: 'Planınız {date} tarihinde sona eriyor.', en: 'Your plan ends on {date}.' },
  'notice.renewSaved': { tr: 'Kayıtlı kartla yenile', en: 'Renew with saved card' },
  'notice.renewNow': { tr: 'Şimdi yenile', en: 'Renew now' },
  'notice.manualReview': {
    tr: 'Son ödemenin sonucunu doğruluyoruz. Erişiminiz {grace} tarihine kadar sürer. Beklemek istemezseniz şimdi ödeyebilirsiniz; iki ödeme de geçerse fazlasını iade ederiz.',
    en: "We're verifying the last payment. You keep access until {grace}. You can pay now if you'd rather not wait; if both payments go through, we refund the extra one.",
  },
  'notice.processing': {
    tr: 'Bu dönemin ödemesi şu anda işleniyor; sonucu birkaç dakika içinde göreceksiniz.',
    en: "This period's payment is being processed; you'll see the result in a few minutes.",
  },
  'notice.ownerPaying': {
    tr: 'Başlattığınız bir ödemenin sonucunu bekliyoruz. Ödemeyi tamamlamadıysanız yeniden ödeyebilirsiniz; iki ödeme de geçerse fazlasını iade ederiz.',
    en: "We're waiting for the result of a payment you started. If you didn't finish it, you can pay again; if both payments go through, we refund the extra one.",
  },

  // ── Review page (§12.4) ──
  'review.eyebrow': { tr: 'GÜVENLİ ÖDEME', en: 'SECURE PAYMENT' },
  'review.cancel': { tr: 'Vazgeç', en: 'Cancel' },
  'review.title': { tr: 'Ödeme özeti', en: 'Order summary' },
  'review.renewTitle': { tr: 'Aboneliği yenile', en: 'Renew subscription' },
  'review.replaceTitle': { tr: 'Kartı değiştir', en: 'Replace card' },
  'review.monthly': { tr: 'Aylık', en: 'Monthly' },
  'review.yearly': { tr: 'Yıllık', en: 'Yearly' },
  'review.yearlyHint': { tr: '2 ay hediye', en: '2 months free' },
  'review.cycle': { tr: 'Ödeme dönemi', en: 'Billing period' },
  'review.period': { tr: 'Dönem: {from} – {to}', en: 'Period: {from} – {to}' },
  'review.businesses': { tr: '{count} işletme', en: '{count} businesses' },
  'review.addonsTitle': { tr: 'Ek modüller', en: 'Add-on modules' },
  'review.addonsNote': {
    tr: 'Ek modüller tüm işletmelerinizde açılır ve tutara dahildir.',
    en: 'Add-on modules turn on for all of your businesses and are included in the amount.',
  },
  'review.businessOne': { tr: '1 işletme', en: '1 business' },
  'review.dueToday': { tr: 'Bugün ödenecek', en: 'Due today' },
  'review.vatIncluded': { tr: 'Türk lirası, KDV dahil', en: 'Turkish lira, VAT included' },
  'review.saveCard': { tr: "Kartımı sonraki ödemeler için PayNKolay'da kaydet", en: 'Save my card at PayNKolay for future payments' },
  'review.saveNewCard': { tr: 'Kartımı kaydet', en: 'Save my card' },
  'review.saveLater': {
    tr: 'Kart kaydı, hesabınız doğrulandıktan 24 saat sonra açılır. Şimdilik kart kaydetmeden ödeyebilirsiniz.',
    en: 'Saving a card becomes available 24 hours after your account is verified. For now you can pay without saving it.',
  },
  'review.savedCardSelect': {
    tr: 'PayNKolay sayfasında kayıtlı kartınızı seçip 3D Secure ile onaylayın.',
    en: 'Pick your saved card on the PayNKolay page and confirm with 3D Secure.',
  },
  'review.enterCard': {
    tr: "Kart bilgilerinizi PayNKolay'ın sayfasında girip 3D Secure ile onaylayın.",
    en: "Enter your card on PayNKolay's page and confirm with 3D Secure.",
  },
  'review.saveNewHint': {
    tr: 'Yeni kartınız doğrulandıktan sonra eski kayıtlı kartınızın yerini alır.',
    en: 'Once verified, your new card replaces the card you saved before.',
  },
  'review.replaceBody': {
    tr: 'Yeni kartınız bir ödemeyle kaydedilir: sonraki dönemi ({amount}) şimdi ödersiniz, süre {renewsAt} tarihinden sonraya eklenir ({newEnd} tarihine kadar).',
    en: 'Your new card is saved with a payment: you pay the next period ({amount}) now, and the time is added after {renewsAt} (until {newEnd}).',
  },
  'review.replaceRequired': {
    tr: 'Kartın değişmesi için bu kutuyu işaretleyin.',
    en: 'Tick this box to replace the card.',
  },
  'review.pay': { tr: '{amount} öde', en: 'Pay {amount}' },
  'review.redirecting': { tr: 'Yönlendiriliyor', en: 'Redirecting' },
  'review.obligation': {
    tr: '“{amount} öde” düğmesine basarak {amount} ödeme yükümlülüğü altına girdiğinizi kabul edersiniz.',
    en: 'By pressing “Pay {amount}” you accept the obligation to pay {amount}.',
  },
  'review.trust': { tr: "3D Secure ödeme. Kart bilgileri PayNKolay'da girilir.", en: '3D Secure payment. Card details are entered at PayNKolay.' },
  'review.legal': { tr: 'Mesafeli Hizmet Sözleşmesi, İade ve İptal Politikası', en: 'Distance Services Agreement, Refund and Cancellation Policy' },
  'review.distance': { tr: 'Mesafeli Hizmet Sözleşmesi', en: 'Distance Services Agreement' },
  'review.refund': { tr: 'İade ve İptal Politikası', en: 'Refund and Cancellation Policy' },
  'review.pastDue': {
    tr: 'Son dönemin ödemesi alınamadı. Bu ödemeyle planınız kesintisiz devam eder.',
    en: 'The last period was not paid. This payment keeps your plan running without a gap.',
  },
  'review.noPlan': {
    tr: 'Bu paket için kartla ödeme şu an açık değil.',
    en: 'Card payment is not available for this plan right now.',
  },
  'review.backToPanel': { tr: 'Panele dön', en: 'Back to dashboard' },
  'review.impersonating': {
    tr: 'Destek oturumunda ödeme başlatılamaz. Ödemeyi hesap sahibi kendi oturumunda yapar.',
    en: "A payment can't be started during a support session. The account owner pays from their own session.",
  },
  'review.ownerOnly': {
    tr: 'Ödemeyi yalnız hesap sahibi yapabilir.',
    en: 'Only the account owner can pay.',
  },
  'review.err.consent_required': {
    tr: 'Kartın kaydedilmesi için onay kutusunu işaretlemeniz gerekir.',
    en: 'Saving the card needs your consent.',
  },
  'review.err.terms_changed': {
    tr: 'Fiyat ya da koşullar değişti. Güncel tutarı kontrol edip yeniden deneyin.',
    en: 'The price or terms changed. Check the updated amount and try again.',
  },
  'review.err.renewal_in_progress': {
    tr: 'Bu dönem için başka bir ödeme şu anda doğrulanıyor. Sonucu Hesabım sayfasında görürsünüz; ödeme geçmezse buradan yeniden ödeyebilirsiniz.',
    en: 'Another payment for this period is being confirmed. You will see the result under Account; if it fails, you can pay again here.',
  },
  'review.err.verification_required': {
    tr: 'Ödeme için güvenlik doğrulaması gerekiyor: yeniden giriş yapın. Sorun sürerse {email} adresine yazın.',
    en: 'This payment needs a security check: sign in again. If the problem continues, write to {email}.',
  },
  'review.verify.stale': {
    tr: 'Ödemeden önce güvenlik doğrulaması gerekiyor: son girişiniz 24 saatten eski. Yeniden giriş yapın, ardından bu sayfaya dönersiniz.',
    en: 'A security check is needed before paying: your last sign-in is more than 24 hours old. Sign in again and you will come back to this page.',
  },
  'review.verify.noScore': {
    tr: 'Son girişinizde güvenlik kontrolü tamamlanamadı; tarayıcınız ya da bir eklenti Google reCAPTCHA\'yı engellemiş olabilir. Engelleyiciyi bu site için kapatıp yeniden giriş yapın. Sorun sürerse {email} adresine yazın.',
    en: 'The security check did not complete at your last sign-in; your browser or an extension may have blocked Google reCAPTCHA. Allow it for this site and sign in again. If the problem continues, write to {email}.',
  },
  'review.verify.lowScore': {
    tr: 'Son girişiniz güvenlik kontrolünden geçmedi. Yeniden giriş yapın; sorun sürerse {email} adresine yazın.',
    en: 'Your last sign-in did not pass the security check. Sign in again; if the problem continues, write to {email}.',
  },
  'review.verify.button': { tr: 'Yeniden giriş yap', en: 'Sign in again' },
  'review.expired': {
    tr: 'Planınızın süresi doldu. Devam etmek için bir paket seçin.',
    en: 'Your plan has ended. Pick a plan to continue.',
  },
  'review.seePlans': { tr: 'Paketleri gör', en: 'See plans' },
  'review.err.save_not_allowed': {
    tr: 'Kart kaydı şu an kullanılamıyor; ödemeyi kart kaydetmeden yapabilirsiniz.',
    en: "Saving a card isn't available yet; you can pay without saving it.",
  },
  'review.err.rate_limited': { tr: 'Çok fazla deneme yapıldı. Bir süre sonra tekrar deneyin.', en: 'Too many attempts. Try again later.' },
  'review.err.unavailable': {
    tr: 'Kartla ödeme şu an kullanılamıyor. Biraz sonra tekrar deneyin.',
    en: 'Card payment is unavailable right now. Try again a little later.',
  },
  'review.err.origin_mismatch': {
    tr: 'Ödeme isteği doğrulanamadı. Sayfayı yenileyip tekrar deneyin.',
    en: "The payment request couldn't be verified. Reload the page and try again.",
  },
  'review.err.owner_only': { tr: 'Ödemeyi yalnız hesap sahibi yapabilir.', en: 'Only the account owner can pay.' },
  'review.err.impersonation_blocked': {
    tr: 'Destek oturumunda ödeme başlatılamaz.',
    en: "A payment can't be started during a support session.",
  },
  'review.err.plan_too_small': {
    tr: 'Bu paket, hesabınızdaki işletme sayısı için küçük. Daha büyük bir paket seçin.',
    en: 'This plan is too small for the businesses on your account. Pick a larger plan.',
  },

  // ── Saved-card page (/billing/{l}/card, outside the dashboard gate) ──
  'card.title': { tr: 'Kayıtlı kart', en: 'Saved card' },
  'card.body': {
    tr: "Kartınız PayNKolay'da saklanır; kart numaranız Buaze'ye ulaşmaz. Kartı buradan istediğiniz zaman kaldırabilirsiniz.",
    en: 'Your card is stored by PayNKolay; your card number never reaches Buaze. You can remove it here at any time.',
  },
  'card.none': { tr: 'Kayıtlı kartınız yok.', en: 'You have no saved card.' },

  // ── Hand-off page (§12.5) ──
  'inter.eyebrow': { tr: 'GÜVENLİ ÖDEME', en: 'SECURE PAYMENT' },
  'inter.title': { tr: "PayNKolay'a geçiyorsunuz", en: 'Taking you to PayNKolay' },
  'inter.body': {
    tr: "Kart bilgilerinizi PayNKolay'ın sayfasında girersiniz; Buaze kart numaranızı görmez.",
    en: "You enter your card on PayNKolay's page; Buaze never sees your card number.",
  },
  'inter.save': { tr: "Kartınız PayNKolay'da saklanacak.", en: 'Your card will be stored by PayNKolay.' },
  'inter.auto': {
    tr: 'Otomatik yenileme: {date} tarihinden itibaren her ay {amount}. İstediğiniz an kapatabilirsiniz.',
    en: 'Auto-renew: {amount} every month from {date}. Turn off anytime.',
  },
  'inter.autoYearly': {
    tr: 'Otomatik yenileme: {date} tarihinden itibaren her yıl {amount}. İstediğiniz an kapatabilirsiniz.',
    en: 'Auto-renew: {amount} every year from {date}. Turn off anytime.',
  },
  'inter.button': { tr: 'Güvenli ödemeye devam et', en: 'Continue to secure payment' },
  'inter.cancel': { tr: 'Vazgeç', en: 'Cancel' },
  'inter.noscript': { tr: 'Devam etmek için düğmeye basın.', en: 'Press the button to continue.' },
  'inter.trust': { tr: '3D Secure, PayNKolay (Nkolay Ödeme Kuruluşu)', en: '3D Secure, PayNKolay (Nkolay Ödeme Kuruluşu)' },
  'inter.renew': { tr: 'Yenileme', en: 'Renewal' },
  'inter.extras': {
    tr: 'Fiyata {count} ek işletme dahil (işletme başı fiyat).',
    en: 'Includes {count} more businesses at the per-business price.',
  },
  'inter.addons': {
    tr: 'Ek modüller: {names}.',
    en: 'Add-on modules: {names}.',
  },
  'inter.credit': {
    tr: 'Mevcut paketinizde kalan günlerin değeri yeni pakete {days} gün olarak eklenir; yeni dönem {date} tarihinde başlar.',
    en: 'The unused days of your current plan carry over as {days} days of the new plan; the new period starts on {date}.',
  },
  'inter.replace': { tr: 'Kart değişikliği', en: 'Card replacement' },

  // ── Result page (§12.6) ──
  'result.success': { tr: 'Ödemeniz alındı', en: 'Payment received' },
  'result.successBody': { tr: 'Planınız {date} tarihine kadar açık.', en: 'Your plan is active until {date}.' },
  'result.successGeneric': { tr: 'Planınız güncellendi.', en: 'Your plan has been updated.' },
  'result.cardSaved': { tr: 'Kartınız kaydedildi: •••• {last4}', en: 'Card saved: •••• {last4}' },
  'result.cardSavedGeneric': { tr: 'Kartınız kaydedildi.', en: 'Your card was saved.' },
  'result.cardNotSaved': {
    tr: 'Ödemeniz alındı ancak kartınız kaydedilemedi. Bir sonraki ödemede yeniden deneyebilirsiniz.',
    en: "Your payment went through but the card couldn't be saved. You can try again at your next payment.",
  },
  'result.cardPending': {
    tr: 'Kart kaydınız PayNKolay ile doğrulanıyor; birkaç dakika içinde Hesabım sayfasında görünür.',
    en: 'Your card is being confirmed with PayNKolay; it appears under Account within a few minutes.',
  },
  'result.failed': { tr: 'Ödeme onaylanmadı', en: 'Payment not confirmed' },
  'result.failedBody': {
    tr: 'Kartınızdan tutar çekildiğini görürseniz bize yazın; kontrol edip düzeltiriz.',
    en: "If you see a charge on your card, write to us and we'll check and fix it.",
  },
  'result.pending': { tr: 'Ödeme kontrol ediliyor', en: 'Checking your payment' },
  'result.pendingBody': {
    tr: 'Sonucu birkaç dakika içinde burada ve e-postanızda göreceksiniz.',
    en: "You'll see the result here and in your email within a few minutes.",
  },
  'result.review': { tr: 'Ödemeniz inceleniyor', en: 'Your payment is under review' },
  'result.reviewBody': {
    tr: 'Ödemeniz beklenen koşullarla eşleşmedi; dönem eklenmedi ve tutar iade edilecek. Bize yazarsanız hemen kontrol ederiz.',
    en: "Your payment didn't match the expected terms; no period was added and the amount will be refunded. Write to us and we'll check right away.",
  },
  'result.generic': { tr: 'Ödeme sayfası', en: 'Payment' },
  'result.genericBody': {
    tr: 'Ödemenizin durumunu Hesabım sayfasının Plan ve faturalama bölümünde görebilirsiniz.',
    en: 'You can see the status of your payment under Account, Plan & billing.',
  },
  'result.plan': { tr: 'Paket', en: 'Plan' },
  'result.amount': { tr: 'Tutar', en: 'Amount' },
  'result.periodEnd': { tr: 'Dönem sonu', en: 'Period end' },
  'result.card': { tr: 'Kart', en: 'Card' },
  'result.back': { tr: 'Panele dön', en: 'Back to dashboard' },
  'result.retry': { tr: 'Tekrar dene', en: 'Try again' },
  'result.pricing': { tr: 'Paketleri gör', en: 'See plans' },
  'result.support': { tr: 'Destek: {email}', en: 'Support: {email}' },

  // ── Plan picker (§12.7) ──
  'picker.title': { tr: 'Paket seç', en: 'Pick a plan' },
  'picker.intro': {
    tr: "Ödeme PayNKolay'ın güvenli sayfasında alınır. Her ödeme bir ay ya da bir yıl açar; kartınızdan otomatik çekim yapılmaz.",
    en: "Payment is taken on PayNKolay's secure page. Each payment opens one month or one year; your card is never charged automatically.",
  },
  'picker.introLegacy': {
    tr: "Ödeme PayNKolay'ın güvenli sayfasında alınır. Her ödeme bir ay ya da bir yıl açar; kartınızdan otomatik çekim yapılmaz.",
    en: "Payment is taken on PayNKolay's secure page. Each payment opens one month or one year; your card is never charged automatically.",
  },
  'picker.footer': { tr: 'Güvenli ödeme, 3D Secure, taahhüt yok', en: 'Secure payment, 3D Secure, no commitment' },
  'picker.continue': { tr: 'Devam et, {price}', en: 'Continue, {price}' },
  'picker.extend': { tr: 'Süreyi uzat, {price}', en: 'Extend, {price}' },
  'picker.current': { tr: 'Mevcut paket', en: 'Current plan' },
  'picker.featured': { tr: 'Önerilen', en: 'Recommended' },
  'picker.soon': { tr: 'Yakında', en: 'Coming soon' },
  'picker.soonHint': { tr: 'Bu paket için kartla ödeme henüz açılmadı.', en: 'Card payment is not set up for this plan yet.' },
  'picker.tooSmall': {
    tr: '{count} işletmeniz var; bu paket en çok {max} işletme içindir.',
    en: 'You have {count} businesses; this plan covers up to {max}.',
  },
  'picker.tooSmallButton': { tr: 'İşletme sayınıza yetmez', en: 'Too small for your businesses' },
  'picker.loses': { tr: 'Bu pakette kapanır: {list}', en: 'Turns off on this plan: {list}' },
  'picker.lossLoyalty': { tr: 'Sadakat kartı ({count} üye)', en: 'Loyalty card ({count} members)' },
  'picker.lossLoyaltyOne': { tr: 'Sadakat kartı ({count} üye)', en: 'Loyalty card ({count} member)' },
  'picker.lossMenu': { tr: 'Dijital menü ({count} yayında)', en: 'Digital menu ({count} published)' },
  'picker.lossSurveys': { tr: 'Anketler ({count} yayında)', en: 'Surveys ({count} live)' },
  // Shown under every loss line. Turning the menu module off unpublishes the
  // menu (src/lib/plan-modules.ts) and turning it back on does not publish it
  // again, so the note must not promise that the menu comes back as it was.
  'picker.dataKept': {
    tr: 'Veriler silinmez; daha büyük bir pakete geçince bu özellikler yeniden açılır. Dijital menü kapanırsa yayından da kalkar; müşterilere yeniden göstermek için menü sayfasından yayına almanız gerekir.',
    en: 'Nothing is deleted; these features turn back on with a larger plan. If the digital menu turns off, it is also unpublished; publish it again from the menu page to show it to customers.',
  },
  'picker.preInfoBefore': { tr: 'Ödemeye geçerek ', en: 'By continuing to payment you accept the ' },
  'picker.preInfoContract': { tr: 'Mesafeli Hizmet Sözleşmesi’ni', en: 'Distance Services Agreement' },
  'picker.preInfoMiddle': { tr: ' ve ', en: ' and the ' },
  'picker.preInfoRefund': { tr: 'İade ve İptal Politikası’nı', en: 'Refund and Cancellation Policy' },
  'picker.preInfoAfter': { tr: ' kabul edersiniz.', en: '.' },
  'picker.monthlyShort': { tr: '/ay', en: '/mo' },
  'picker.yearlyShort': { tr: '/yıl', en: '/yr' },
} as const satisfies Record<string, Copy>;

export type BillingCopyKey = keyof typeof BILLING_COPY;

/** The string for `key` in `locale`, with `{name}` placeholders filled (missing values become ''). */
export function billingText(key: BillingCopyKey, locale: BillingLocale, vars: Record<string, string | number> = {}): string {
  const entry: Copy = BILLING_COPY[key];
  const template = locale === 'en' ? entry.en : entry.tr;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => (name in vars ? String(vars[name]) : ''));
}

/** Error codes the review page can show (`?error=<code>`); anything else is ignored. */
export const REVIEW_ERROR_CODES = [
  'consent_required',
  'terms_changed',
  'renewal_in_progress',
  'verification_required',
  'save_not_allowed',
  'rate_limited',
  'unavailable',
  'origin_mismatch',
  'owner_only',
  'impersonation_blocked',
  'plan_too_small',
] as const;
export type ReviewErrorCode = (typeof REVIEW_ERROR_CODES)[number];

export function reviewErrorCode(value: string | null | undefined): ReviewErrorCode | null {
  return (REVIEW_ERROR_CODES as readonly string[]).includes(value ?? '') ? (value as ReviewErrorCode) : null;
}
