// Texts of the staff pages (CLAUDE.md §68). Staff are addressed politely and
// plainly; an error says what to do next.
import type { DoorLocale } from '@/lib/attendance-door-view';

const TR = {
  htmlTitle: (business: string) => `Mesai | ${business}`,
  otherLanguage: 'English',
  noShift: 'Bugün için planlı mesai yok',
  shift: (hours: string) => `Mesai ${hours}`,

  numberTitle: 'Personel numaranızı yazın',
  numberLead: 'Numaranızı yöneticiniz verir. Telefonunuz sizi hatırlar, bir daha sormaz.',
  numberLabel: 'Personel numarası',
  numberSubmit: 'Devam et',
  numberBusy: 'Bakılıyor…',

  cardTitle: 'Mesai kartı',
  inColumn: 'Giriş',
  outColumn: 'Çıkış',
  weekTotal: 'Bu hafta',

  checkIn: 'Giriş yap',
  checkOut: 'Çıkış yap',
  saving: 'Kaydediliyor…',
  locating: 'Konum doğrulanıyor…',
  placeHint: 'Konumunuz bir kez sorulur ve saklanmaz; yalnız işletmeye uzaklığınız yazılır.',

  askTitle: (since: string) => `Son girişiniz ${since}, çıkışınız yok.`,
  askLead: 'Şimdi hangisini yapıyorsunuz?',
  askOut: 'Çıkış yapıyorum',
  askIn: 'Yeni giriş yapıyorum',

  doneIn: 'Girişiniz kaydedildi',
  doneInLead: (name: string) => `İyi çalışmalar, ${name}.`,
  doneOut: 'Çıkışınız kaydedildi',
  doneOutLead: (name: string, worked: string | null) => (worked ? `Bugün ${worked} çalıştınız. İyi günler, ${name}.` : `İyi günler, ${name}.`),

  notMe: (name: string) => `Ben ${name} değilim`,
  keepMe: (name: string) => `${name} olarak devam et`,
  forget: 'Bu telefonda beni unut',
  notice: 'Aydınlatma metni',
  keeper: (business: string) => `Kayıtlarınızı ${business} tutar.`,

  scanTitle: 'Kapıdaki QR kodu okutun',
  scanLead: 'Giriş ve çıkış yalnız kapıdaki kodla kaydedilir. Telefonunuzun kamerasını koda tutun.',
  oldTitle: 'Bu kod değişti',
  oldLead: 'Kapıdaki güncel QR kodu okutun. Kapıda eski kod asılıysa yöneticinize haber verin.',
  screenTitle: 'Kod artık kapıdaki ekranda',
  screenLead: 'Kapıdaki tablette görünen QR kodu okutun.',
  expiredTitle: 'Kodun süresi doldu',
  expiredLead: 'Kapıdaki kodu yeniden okutun.',
  closedTitle: 'Mesai takibi şu an kapalı',
  closedLead: 'Giriş ve çıkış kaydedilmiyor. Yöneticinize haber verin.',

  errors: {
    WRONG_CODE: 'Bu numarayla kayıtlı kimse yok. Numaranızı yöneticinize sorun.',
    TOO_MANY_TRIES: 'Çok fazla yanlış numara denendi. 10 dakika sonra tekrar deneyin.',
    PASS_EXPIRED: 'Süre doldu. Kapıdaki kodu yeniden okutun.',
    UNKNOWN_PHONE: 'Telefonunuz tanınmadı. Numaranızı yeniden yazın.',
    ALREADY_IN: 'Zaten giriş yapmışsınız.',
    NOT_IN: 'Önce giriş yapmanız gerekiyor.',
    STAFF_GONE: 'Bu numara artık kullanılmıyor. Yöneticinize sorun.',
    PLACE_REQUIRED: 'Konum izni olmadan kaydedilemiyor.',
    CLOSED: 'Mesai takibi şu an kapalı. Yöneticinize haber verin.',
    RATE_LIMIT: 'Çok hızlı denediniz. Bir dakika sonra tekrar deneyin.',
    OFFLINE: 'Bağlantı yok. İnternetinizi kontrol edip tekrar deneyin.',
    DEFAULT: 'Kaydedilemedi. Tekrar deneyin.',
  } as Record<string, string>,
  tooFar: (distance: string) => `İşletmeden yaklaşık ${distance} uzakta görünüyorsunuz. Kapının önünde tekrar deneyin.`,
  placeHelpTitle: 'Konum izni kapalı',
  placeHelpIphone: 'iPhone: Ayarlar, Gizlilik ve Güvenlik, Konum Servisleri, Safari Web Siteleri, "Uygulamayı Kullanırken".',
  placeHelpAndroid: 'Android: adres çubuğundaki simgeye dokunun, İzinler, Konum, İzin ver.',
  tryAgain: 'Tekrar dene',

  // door screen
  screenHtmlTitle: (business: string) => `Kapı ekranı | ${business}`,
  screenScan: 'Girerken ve çıkarken okutun',
  screenScanLead: 'Telefonunuzun kamerasını koda tutun. Kod 30 saniyede bir değişir.',
  screenOffline: 'Bağlantı yok',
  screenOfflineLead: 'İnternet gelince kod kendiliğinden görünür.',
  screenPad: 'Telefonum yok',
  screenPadTitle: 'Numaranızı yazın',
  screenPadClear: 'Sil',
  screenPadBack: 'Vazgeç',
  screenHello: (name: string) => `Merhaba ${name}`,
  screenSince: (since: string) => `Son girişiniz ${since}`,
  screenDoneIn: (name: string) => `Hoş geldiniz ${name}`,
  screenDoneOut: (name: string) => `Güle güle ${name}`,
  screenFull: 'Tam ekran',
  screenOldTitle: 'Bu bağlantı değişti',
  screenOldLead: 'Buaze panelinde Mesai takibi sayfasını açın, Ayarlar sekmesindeki yeni kapı ekranı bağlantısını bu tablette açın.',
};

export type DoorCopy = typeof TR;

const EN: DoorCopy = {
  htmlTitle: (business) => `Staff hours | ${business}`,
  otherLanguage: 'Türkçe',
  noShift: 'No shift planned for today',
  shift: (hours) => `Shift ${hours}`,

  numberTitle: 'Type your staff number',
  numberLead: 'Your manager gives you the number. Your phone remembers you and will not ask again.',
  numberLabel: 'Staff number',
  numberSubmit: 'Continue',
  numberBusy: 'Checking…',

  cardTitle: 'Time card',
  inColumn: 'In',
  outColumn: 'Out',
  weekTotal: 'This week',

  checkIn: 'Check in',
  checkOut: 'Check out',
  saving: 'Saving…',
  locating: 'Checking your location…',
  placeHint: 'Your location is asked for once and not stored; only the distance to the business is noted.',

  askTitle: (since) => `You last checked in at ${since} and never checked out.`,
  askLead: 'What are you doing now?',
  askOut: 'I am leaving',
  askIn: 'I am arriving',

  doneIn: 'You are checked in',
  doneInLead: (name) => `Have a good shift, ${name}.`,
  doneOut: 'You are checked out',
  doneOutLead: (name, worked) => (worked ? `You worked ${worked} today. Have a good day, ${name}.` : `Have a good day, ${name}.`),

  notMe: (name) => `I am not ${name}`,
  keepMe: (name) => `Continue as ${name}`,
  forget: 'Forget me on this phone',
  notice: 'Privacy notice',
  keeper: (business) => `${business} keeps your records.`,

  scanTitle: 'Scan the QR code at the door',
  scanLead: 'You check in and out only with the code at the door. Point your phone camera at it.',
  oldTitle: 'This code has changed',
  oldLead: 'Scan the current QR code at the door. If the old one is still hanging there, tell your manager.',
  screenTitle: 'The code is now on the door screen',
  screenLead: 'Scan the QR code shown on the tablet at the door.',
  expiredTitle: 'This code has expired',
  expiredLead: 'Scan the code at the door again.',
  closedTitle: 'Staff hours are off right now',
  closedLead: 'Nothing is being recorded. Tell your manager.',

  errors: {
    WRONG_CODE: 'Nobody is registered with this number. Ask your manager for yours.',
    TOO_MANY_TRIES: 'Too many wrong numbers. Try again in 10 minutes.',
    PASS_EXPIRED: 'Time is up. Scan the code at the door again.',
    UNKNOWN_PHONE: 'Your phone was not recognised. Type your number again.',
    ALREADY_IN: 'You are already checked in.',
    NOT_IN: 'You need to check in first.',
    STAFF_GONE: 'This number is no longer in use. Ask your manager.',
    PLACE_REQUIRED: 'It cannot be saved without location access.',
    CLOSED: 'Staff hours are off right now. Tell your manager.',
    RATE_LIMIT: 'Too many tries. Try again in a minute.',
    OFFLINE: 'No connection. Check your internet and try again.',
    DEFAULT: 'Could not save. Try again.',
  },
  tooFar: (distance) => `You seem to be about ${distance} from the business. Try again at the door.`,
  placeHelpTitle: 'Location access is off',
  placeHelpIphone: 'iPhone: Settings, Privacy & Security, Location Services, Safari Websites, "While Using the App".',
  placeHelpAndroid: 'Android: tap the icon in the address bar, Permissions, Location, Allow.',
  tryAgain: 'Try again',

  screenHtmlTitle: (business) => `Door screen | ${business}`,
  screenScan: 'Scan on the way in and out',
  screenScanLead: 'Point your phone camera at the code. It changes every 30 seconds.',
  screenOffline: 'No connection',
  screenOfflineLead: 'The code comes back by itself once the internet is back.',
  screenPad: 'I have no phone',
  screenPadTitle: 'Type your number',
  screenPadClear: 'Delete',
  screenPadBack: 'Cancel',
  screenHello: (name) => `Hello ${name}`,
  screenSince: (since) => `You checked in at ${since}`,
  screenDoneIn: (name) => `Welcome ${name}`,
  screenDoneOut: (name) => `Goodbye ${name}`,
  screenFull: 'Full screen',
  screenOldTitle: 'This link has changed',
  screenOldLead: 'Open Staff hours in the Buaze panel and open the new door screen link from the Settings tab on this tablet.',
};

export function doorCopy(locale: DoorLocale): DoorCopy {
  return locale === 'en' ? EN : TR;
}

/** 480 → "480 m", 1240 → "1,2 km". */
export function distanceText(meters: number, locale: DoorLocale): string {
  if (meters < 1000) return `${Math.max(10, Math.round(meters / 10) * 10)} m`;
  return `${(meters / 1000).toLocaleString(locale === 'en' ? 'en-GB' : 'tr-TR', { maximumFractionDigits: 1 })} km`;
}
