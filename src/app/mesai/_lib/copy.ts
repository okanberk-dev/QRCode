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
  held: 'Önceki saatleriniz, bu telefonla ilk kaydınızı yapınca görünür.',

  checkIn: 'Giriş yap',
  checkOut: 'Çıkış yap',
  saving: 'Kaydediliyor…',
  locating: 'Konum doğrulanıyor…',
  placeHint: 'Kapıda olduğunuz konumunuzdan anlaşılır. Konumunuz saklanmaz, yalnız uzaklığınız yazılır.',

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
  savedIn: (at: string) => (at ? `Girişiniz kayıtlı: ${at}` : 'Girişiniz kayıtlı'),
  savedInLead: 'Çıkarken kapıdaki kodu okutun.',
  savedInAgain: 'Yeniden giriş yapmanıza gerek yok.',
  savedOut: (at: string) => `Çıkışınız kayıtlı: ${at}`,
  savedOutLead: 'Tekrar geldiğinizde kapıdaki kodu okutun.',
  savedOutAgain: 'Yeniden çıkış yapmanıza gerek yok.',
  notIn: 'Açık bir girişiniz görünmüyor',
  notInLead: 'Şimdi geldiyseniz giriş yapın. Saatiniz eksikse yöneticinize söyleyin.',
  oldTitle: 'Bu kod değişti',
  oldLead: 'Kapıdaki güncel QR kodu okutun. Kapıda eski kod asılıysa yöneticinize haber verin.',
  screenTitle: 'Kod artık kapıdaki tablette',
  screenLead: 'Kapıdaki tablette görünen QR kodu okutun.',
  expiredTitle: 'Kodun süresi doldu',
  expiredLead: 'Kapıdaki kodu yeniden okutun.',
  closedTitle: 'Mesai takibi şu an kapalı',
  closedLead: 'Giriş ve çıkış kaydedilmiyor. Yöneticinize haber verin.',

  errors: {
    WRONG_CODE: 'Bu numarayla kayıtlı kimse yok. Numaranızı yöneticinize sorun.',
    TOO_MANY_TRIES: 'Çok fazla yanlış numara denendi. 10 dakika sonra tekrar deneyin.',
    PASS_EXPIRED: 'Süre doldu. Kapıdaki kodu yeniden okutun.',
    UNKNOWN_PHONE: 'Telefonunuz tanınmadı, kayıt yapılmadı. Numaranızı yeniden yazın.',
    ALREADY_IN: 'Girişiniz zaten kayıtlı.',
    NOT_IN: 'Açık bir girişiniz görünmüyor.',
    STAFF_GONE: 'Bu numara artık kullanılmıyor. Yöneticinize sorun.',
    PLACE_REQUIRED: 'Konum izni olmadan kaydedilemiyor.',
    PLACE_UNCLEAR: 'Telefonunuz yalnız yaklaşık konum veriyor, kapıda olduğunuz anlaşılamıyor.',
    PLACE_UNAVAILABLE: 'Telefonunuz yerini bulamadı.',
    CLOSED: 'Mesai takibi şu an kapalı. Yöneticinize haber verin.',
    RATE_LIMIT: 'Çok hızlı denediniz. Bir dakika sonra tekrar deneyin.',
    OFFLINE: 'Bağlantı kurulamadı. İnternetinizi kontrol edip tekrar deneyin.',
    DEFAULT: 'Bir sorun oldu. Tekrar deneyin.',
  } as Record<string, string>,
  tooFar: (distance: string) => `Kapıdan yaklaşık ${distance} uzakta görünüyorsunuz. Kapının önünde tekrar deneyin.`,
  /** What to do about it, by error. */
  placeHelp: {
    PLACE_REQUIRED: [
      'iPhone: Ayarlar, Gizlilik ve Güvenlik, Konum Servisleri, Safari Web Siteleri, "Uygulamayı Kullanırken".',
      'Android: adres çubuğundaki simgeye dokunun, İzinler, Konum, İzin ver.',
    ],
    PLACE_UNCLEAR: [
      'iPhone: Ayarlar, Gizlilik ve Güvenlik, Konum Servisleri, Safari Web Siteleri, "Kesin Konum"u açın.',
      'Android: Ayarlar, Konum, Uygulama konum izinleri, Chrome, "Kesin konumu kullan"ı açın.',
      'Sonra kapının önünde tekrar deneyin.',
    ],
    PLACE_UNAVAILABLE: ['Telefonunuzun konum servisini açın ve tekrar deneyin. Olmuyorsa yöneticiniz saatinizi elle ekleyebilir.'],
  } as Record<string, string[]>,

  managerTitle: 'Kod çalışıyor',
  managerLead: 'Personeliniz kodu okutunca bu sayfayı görür. Bu notu yalnız siz görüyorsunuz.',
  managerLeadNoPlace: 'Şimdi kapının konumunu kaydedin: kodun fotoğrafını çeken uzaktan okutamaz.',
  managerPlace: 'Kapının konumunu kaydet',
  managerPlaceAgain: 'Kapının konumunu yeniden kaydet',
  managerPanel: 'Panelde aç',

  // the place of the door, saved by the owner's phone
  placeHtmlTitle: (business: string) => `Kapının konumu | ${business}`,
  placeTitle: 'Kapının konumunu kaydedin',
  placeLead: 'Kodu astığınız yerin önünde durun ve düğmeye dokunun. Personel yalnız buraya yakınken giriş çıkış yapabilir.',
  placeSave: 'Konumu kaydet',
  placeSaving: 'Konum okunuyor…',
  placeDoneTitle: 'Kapının konumu kayıtlı',
  placeDoneLead: (accuracy: string) => `Telefonunuz ${accuracy} hassasiyetle okudu. Uzaktan okutulan kod artık kayıt yapmaz.`,
  placeTry: 'Şimdi kodu okutup deneyebilirsiniz.',
  placeRough: (accuracy: string) => `Konum henüz net değil (${accuracy} sapma). Kapının dışına çıkıp birkaç saniye bekleyin, sonra tekrar dokunun.`,
  placeRefused: 'Konum izni verilmedi. İzin verip tekrar deneyin.',
  placeNotFound: 'Telefonunuz yerini bulamadı. Konum servisini açıp tekrar deneyin.',
  placeExpiredTitle: 'Bu bağlantı artık geçerli değil',
  placeExpiredLead: 'Panelde Mesai takibi sayfasından yenisini açın. Bağlantı 30 dakika geçerlidir.',
  placeClosedLead: 'Konum kaydedilmedi. Mesai takibi panelden açılınca yeniden deneyin.',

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
  /** Said differently on the tablet, which everyone uses. */
  screenErrors: {
    TOO_MANY_TRIES: 'Çok fazla yanlış numara yazıldı. Bir dakika sonra tekrar deneyin.',
    OFFLINE: 'Bağlantı kurulamadı. Tekrar deneyin.',
    NO_KEYPAD: 'Numarayla giriş kapatıldı. Kodu telefonunuzla okutun.',
    OLD_LINK: 'Bu tabletin bağlantısı değişti. Yöneticinize haber verin.',
  } as Record<string, string>,
  screenOldTitle: 'Bu bağlantı değişti',
  screenOldLead: 'Buaze panelinde Mesai takibi sayfasını açın, Ayarlar sekmesindeki yeni tablet bağlantısını bu tablette açın.',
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
  held: 'Your earlier hours appear once you have checked in or out with this phone.',

  checkIn: 'Check in',
  checkOut: 'Check out',
  saving: 'Saving…',
  locating: 'Checking your location…',
  placeHint: 'Your location shows that you are at the door. It is not stored; only the distance is noted.',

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
  savedIn: (at) => (at ? `Your check-in is saved: ${at}` : 'Your check-in is saved'),
  savedInLead: 'Scan the code at the door when you leave.',
  savedInAgain: 'You do not need to check in again.',
  savedOut: (at) => `Your check-out is saved: ${at}`,
  savedOutLead: 'Scan the code at the door when you come back.',
  savedOutAgain: 'You do not need to check out again.',
  notIn: 'You are not checked in',
  notInLead: 'If you are arriving now, check in. If a time is missing, tell your manager.',
  oldTitle: 'This code has changed',
  oldLead: 'Scan the current QR code at the door. If the old one is still hanging there, tell your manager.',
  screenTitle: 'The code is now on the tablet',
  screenLead: 'Scan the QR code shown on the tablet at the door.',
  expiredTitle: 'This code has expired',
  expiredLead: 'Scan the code at the door again.',
  closedTitle: 'Staff hours are off right now',
  closedLead: 'Nothing is being recorded. Tell your manager.',

  errors: {
    WRONG_CODE: 'Nobody is registered with this number. Ask your manager for yours.',
    TOO_MANY_TRIES: 'Too many wrong numbers. Try again in 10 minutes.',
    PASS_EXPIRED: 'Time is up. Scan the code at the door again.',
    UNKNOWN_PHONE: 'Your phone was not recognised and nothing was saved. Type your number again.',
    ALREADY_IN: 'Your check-in is already saved.',
    NOT_IN: 'You are not checked in.',
    STAFF_GONE: 'This number is no longer in use. Ask your manager.',
    PLACE_REQUIRED: 'It cannot be saved without location access.',
    PLACE_UNCLEAR: 'Your phone gives only an approximate location, so it cannot show that you are at the door.',
    PLACE_UNAVAILABLE: 'Your phone could not find its location.',
    CLOSED: 'Staff hours are off right now. Tell your manager.',
    RATE_LIMIT: 'Too many tries. Try again in a minute.',
    OFFLINE: 'No connection. Check your internet and try again.',
    DEFAULT: 'Something went wrong. Try again.',
  },
  tooFar: (distance) => `You seem to be about ${distance} from the door. Try again at the door.`,
  placeHelp: {
    PLACE_REQUIRED: [
      'iPhone: Settings, Privacy & Security, Location Services, Safari Websites, "While Using the App".',
      'Android: tap the icon in the address bar, Permissions, Location, Allow.',
    ],
    PLACE_UNCLEAR: [
      'iPhone: Settings, Privacy & Security, Location Services, Safari Websites, turn on "Precise Location".',
      'Android: Settings, Location, App location permissions, Chrome, turn on "Use precise location".',
      'Then try again at the door.',
    ],
    PLACE_UNAVAILABLE: ['Turn on location services on your phone and try again. If it does not work, your manager can add your time by hand.'],
  },

  managerTitle: 'The code works',
  managerLead: 'Your staff see this page when they scan the code. Only you see this note.',
  managerLeadNoPlace: 'Now save where the door is: a photo of the code will be worth nothing from afar.',
  managerPlace: 'Save the location of the door',
  managerPlaceAgain: 'Save the location of the door again',
  managerPanel: 'Open in the panel',

  placeHtmlTitle: (business) => `Location of the door | ${business}`,
  placeTitle: 'Save where the door is',
  placeLead: 'Stand in front of the code you put up and tap the button. Staff can check in and out only near this spot.',
  placeSave: 'Save the location',
  placeSaving: 'Reading the location…',
  placeDoneTitle: 'The location of the door is saved',
  placeDoneLead: (accuracy) => `Your phone read it within ${accuracy}. A code scanned from afar no longer records anything.`,
  placeTry: 'You can scan the code now to try it.',
  placeRough: (accuracy) => `The location is not precise yet (off by ${accuracy}). Step outside the door, wait a few seconds and tap again.`,
  placeRefused: 'Location access was refused. Allow it and try again.',
  placeNotFound: 'Your phone could not find its location. Turn on location services and try again.',
  placeExpiredTitle: 'This link is no longer valid',
  placeExpiredLead: 'Open a new one from Staff hours in the panel. A link is good for 30 minutes.',
  placeClosedLead: 'The location was not saved. Try again once Staff hours are on in the panel.',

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
  screenErrors: {
    TOO_MANY_TRIES: 'Too many wrong numbers. Try again in a minute.',
    OFFLINE: 'No connection. Try again.',
    NO_KEYPAD: 'Checking in by number is off. Scan the code with your phone.',
    OLD_LINK: 'The link of this tablet has changed. Tell your manager.',
  },
  screenOldTitle: 'This link has changed',
  screenOldLead: 'Open Staff hours in the Buaze panel and open the new tablet link from the Settings tab on this tablet.',
};

export function doorCopy(locale: DoorLocale): DoorCopy {
  return locale === 'en' ? EN : TR;
}

/** 480 → "480 m", 1240 → "1,2 km". */
export function distanceText(meters: number, locale: DoorLocale): string {
  if (meters < 1000) return `${Math.max(10, Math.round(meters / 10) * 10)} m`;
  return `${(meters / 1000).toLocaleString(locale === 'en' ? 'en-GB' : 'tr-TR', { maximumFractionDigits: 1 })} km`;
}
