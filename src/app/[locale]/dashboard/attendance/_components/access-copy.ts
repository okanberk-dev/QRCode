// Words of the staff panel as the owner sees it (CLAUDE.md §69): how people
// get in, what they ask for. One action has one name in all of them.
import type { PanelLocale } from '@/lib/attendance-panel';
import { dayKeyInZone } from '@/lib/period-window';
import type { StaffAccess } from '@/lib/staff-access';
import { dayWords } from '@/lib/staff-words';
import { resolveDisplayTimeZone } from '@/lib/timezone';

const TR = {
  // while people are added
  choice: {
    label: 'Panele nasıl girsinler?',
    options: { invite: 'Davet gönder', password: 'Şifre ver', number: 'Yalnız numara' },
    hint: {
      invite: 'Personel telefonunda vardiyasını ve saatlerini görür, izin ister. E-postası olana davet hemen gider, diğerlerine WhatsApp ile siz gönderirsiniz.',
      password: 'Herkese kolay bir şifre hazırlanır. Mesajla gönderir ya da fişini yazdırıp verirsiniz.',
      number: 'Panel açılmaz. Kişi kapıdaki kodu okutup numarasını yazar, giriş çıkış yapar.',
    },
    submit: { invite: 'Ekle ve davet et', password: 'Ekle ve şifre ver', number: 'Ekle' },
  },

  // the list after it
  handOver: {
    lead: {
      invite: 'Bağlantıyı açan doğrudan paneline girer, şifre gerekmez.',
      password: 'Şifreler yalnız şimdi görünür. Kaybolursa yenisini verirsiniz.',
      number: 'Numaralar hazır. Herkese kendi numarasını verin.',
    },
    working: 'Hazırlanıyor',
    mailing: 'E-posta gönderiliyor',
    mailed: (email: string) => `Davet ${email} adresine gitti`,
    sent: 'Gönderildi',
    noMail: 'E-posta gönderilemedi, bağlantıyı siz gönderin.',
    manyMails: 'Bu adrese bugün yeterince e-posta gitti, bağlantıyı siz gönderin.',
    retry: 'Yeniden dene',
    notHanded: {
      title: 'Şifreler verildi mi?',
      body: 'Kapattıktan sonra bu şifreler bir daha görünmez.',
      confirm: 'Kapat',
      cancel: 'Listeye dön',
    },
  },
  many: {
    open: (n: number) => (n === 1 ? '1 kişiyi davet et' : `${n} kişiyi davet et`),
    title: 'Panele davet et',
    who: (n: number) => (n === 1 ? 'Davet edilecek 1 kişi:' : `Davet edilecek ${n} kişi:`),
    submit: { invite: 'Davet et', password: 'Şifre ver' },
    done: { invite: 'Davetler hazır', password: 'Şifreler hazır' },
  },

  whatsApp: "WhatsApp'tan gönder",
  copyMessage: 'Mesajı kopyala',
  copyLink: 'Bağlantıyı kopyala',
  copied: 'Kopyalandı',
  copyFailed: 'Kopyalanamadı',

  // one person
  menu: 'Panel erişimi',
  of: (name: string) => `${name}, panel erişimi`,
  state: {
    none: 'Davet edilmedi',
    invited: (day: string) => `Davet gönderildi, ${day}`,
    expired: 'Davetin süresi doldu',
    given: 'Şifresi var, henüz girmedi',
    in: 'Panelini kullanıyor',
  },
  invite: 'Davet et',
  using: (n: number, all: number) => (n === 0 ? 'Henüz kimse panelini açmadı' : n === all ? 'Hepsi panelini kullanıyor' : `${n} kişi panelini kullanıyor`),
  ways: { label: 'Nasıl girsin?', again: 'Giremiyorsa ya da telefonu değiştiyse', send: 'Bağlantı', qr: 'QR kod', password: 'Şifre' },
  send: {
    lead: 'Bağlantıyı açan doğrudan paneline girer, şifre gerekmez. Bir kez kullanılır, 7 gün geçerlidir.',
    email: 'E-posta',
    mail: 'E-posta gönder',
    mailed: (email: string) => `Davet ${email} adresine gitti.`,
    or: 'ya da kendiniz gönderin',
  },
  qr: {
    lead: (name: string) => `${name} telefonunun kamerasıyla okutsun, paneli hemen açılır.`,
    alt: 'Panele giriş kodu',
    waiting: 'Telefon bekleniyor',
    over: 'Kodun süresi doldu',
    again: 'Yeni kod al',
    done: 'Panel açıldı',
    doneOn: (phone: string | null) => (phone ? `Giriş yapılan telefon: ${phone}` : 'Telefonunda giriş yapıldı.'),
  },
  password: {
    lead: 'Telefonu, e-postası ya da numarasıyla birlikte bu şifreyi yazar.',
    make: 'Şifre hazırla',
    makeNew: 'Yeni şifre hazırla',
    own: 'Kendim yazayım',
    ownLabel: 'Şifre',
    ownHint: 'En az 8 karakter. Birkaç kelime yan yana kolay hatırlanır.',
    give: 'Şifreyi ver',
    shown: 'Şifresi',
    once: 'Yalnız şimdi görünür.',
    replaces: 'Eski şifresi çalışmaz olur, açık telefonlarında oturumu kapanır.',
    print: 'Fişi yazdır',
    notHanded: { title: 'Şifre verildi mi?', body: 'Kapattıktan sonra bu şifre bir daha görünmez.', cancel: 'Şifreye dön' },
  },
  phones: {
    title: 'Girişi açık telefonlar',
    signOut: 'Çıkar',
    signOutOf: (phone: string) => `${phone}, çıkar`,
    unknown: 'Telefon',
    since: (day: string) => `${dayWords(day, 'tr')} tarihinden beri`,
  },
  close: {
    do: 'Panelini kapat',
    title: (name: string) => `${name} için panel kapatılsın mı?`,
    body: 'Telefonlarında oturumu kapanır, şifresi ve davetleri geçersiz olur. Kapıda numarasıyla giriş çıkış yapmaya devam eder.',
    done: 'Panel kapatıldı.',
    cancel: 'Vazgeç',
  },
  dismiss: 'Kapat',

  // what staff ask for
  requests: {
    title: (n: number) => (n === 1 ? '1 istek yanıtınızı bekliyor' : `${n} istek yanıtınızı bekliyor`),
    kind: { leave: 'İzin', sick: 'Rapor', time: 'Saat düzeltme' },
    days: (n: number) => (n === 1 ? '' : `${n} gün`),
    recorded: 'Kayıtlı',
    wanted: 'İstediği',
    noRecord: 'kayıt yok',
    noOut: 'çıkış yok',
    approve: 'Onayla',
    decline: 'Reddet',
    of: (action: string, name: string) => `${action}, ${name}`,
    reason: 'Neden? (isteğe bağlı, personel görür)',
    declineDo: 'Reddet',
    cancel: 'Vazgeç',
    approved: 'Onaylandı',
    declined: 'Reddedildi',
  },

  // on the slip
  slip: {
    scan: 'Telefonunuzun kamerasıyla okutun, paneliniz açılır. Vardiyanız ve saatleriniz orada.',
    until: (day: string) => `${dayWords(day, 'tr')} gününe kadar geçerli`,
    signIn: 'Personel paneliniz',
    who: 'Giriş',
    password: 'Şifre',
    door: 'Kapı numaranız',
  },

  // settings
  panel: {
    title: 'Personel paneli',
    lead: 'Personeliniz vardiyasını, saatlerini ve izinlerini telefonunda görür. Kimin gireceğini Personel sekmesinde siz seçersiniz.',
    open: 'Giriş sayfasını aç',
    requests: 'İzin ve saat düzeltme istesinler',
    requestsHint: 'İstekler Bugün sekmesinde onayınızı bekler, siz onaylamadan hiçbir şey değişmez.',
    mails: 'Yeni istekte bana e-posta gelsin',
    mailsTo: (email: string | null) => (email ? `${email} adresine gelir.` : 'İşletmenin bildirim e-postasına gelir.'),
  },
};

export type AccessCopy = typeof TR;

const EN: AccessCopy = {
  choice: {
    label: 'How will they get into their panel?',
    options: { invite: 'Send an invite', password: 'Give a password', number: 'Number only' },
    hint: {
      invite: 'On their phone people see their shifts and hours and ask for leave. Whoever has an e-mail address is invited at once; to the others you send the link over WhatsApp.',
      password: 'Everybody gets an easy password. Send it in a message or print the slip and hand it over.',
      number: 'No panel. They scan the code at the door, type their number and check in and out.',
    },
    submit: { invite: 'Add and invite', password: 'Add and give passwords', number: 'Add' },
  },

  handOver: {
    lead: {
      invite: 'Whoever opens the link is in their panel at once, without a password.',
      password: 'The passwords are shown only now. If one is lost, you give a new one.',
      number: 'The numbers are ready. Give everybody their own.',
    },
    working: 'Getting ready',
    mailing: 'Sending the e-mail',
    mailed: (email) => `Invitation sent to ${email}`,
    sent: 'Sent',
    noMail: 'The e-mail could not be sent, please send the link yourself.',
    manyMails: 'This address has had enough e-mails today, please send the link yourself.',
    retry: 'Try again',
    notHanded: {
      title: 'Have you handed out the passwords?',
      body: 'After closing, these passwords cannot be shown again.',
      confirm: 'Close',
      cancel: 'Back to the list',
    },
  },
  many: {
    open: (n) => (n === 1 ? 'Invite 1 person' : `Invite ${n} people`),
    title: 'Invite to the staff panel',
    who: (n) => (n === 1 ? '1 person to invite:' : `${n} people to invite:`),
    submit: { invite: 'Invite', password: 'Give passwords' },
    done: { invite: 'The invitations are ready', password: 'The passwords are ready' },
  },

  whatsApp: 'Send over WhatsApp',
  copyMessage: 'Copy the message',
  copyLink: 'Copy the link',
  copied: 'Copied',
  copyFailed: 'Could not copy',

  menu: 'Panel access',
  of: (name) => `${name}, panel access`,
  state: {
    none: 'Not invited',
    invited: (day) => `Invited on ${day}`,
    expired: 'The invitation has expired',
    given: 'Has a password, not signed in yet',
    in: 'Uses the panel',
  },
  invite: 'Invite',
  using: (n, all) => (n === 0 ? 'Nobody has opened their panel yet' : n === all ? 'Everybody uses their panel' : `${n} ${n === 1 ? 'person uses' : 'people use'} the panel`),
  ways: { label: 'How will they get in?', again: 'If they cannot get in or have a new phone', send: 'Link', qr: 'QR code', password: 'Password' },
  send: {
    lead: 'Whoever opens the link is in their panel at once, without a password. It works once, for 7 days.',
    email: 'E-mail',
    mail: 'Send the e-mail',
    mailed: (email) => `Invitation sent to ${email}.`,
    or: 'or send it yourself',
  },
  qr: {
    lead: (name) => `${name} scans this with the phone camera and the panel opens.`,
    alt: 'Code for signing in to the panel',
    waiting: 'Waiting for the phone',
    over: 'The code has expired',
    again: 'Get a new code',
    done: 'The panel is open',
    doneOn: (phone) => (phone ? `Signed in on: ${phone}` : 'Signed in on their phone.'),
  },
  password: {
    lead: 'They type this password together with their phone, e-mail address or number.',
    make: 'Make a password',
    makeNew: 'Make a new password',
    own: 'Write my own',
    ownLabel: 'Password',
    ownHint: 'At least 8 characters. A few words in a row are easy to remember.',
    give: 'Give this password',
    shown: 'Their password',
    once: 'Shown only now.',
    replaces: 'The old password stops working and their phones are signed out.',
    print: 'Print the slip',
    notHanded: { title: 'Have you handed over the password?', body: 'After closing, this password cannot be shown again.', cancel: 'Back to the password' },
  },
  phones: {
    title: 'Phones that are signed in',
    signOut: 'Sign out',
    signOutOf: (phone) => `Sign out ${phone}`,
    unknown: 'Phone',
    since: (day) => `since ${dayWords(day, 'en')}`,
  },
  close: {
    do: 'Close the panel',
    title: (name) => `Close the panel of ${name}?`,
    body: 'Their phones are signed out, their password and invitations stop working. At the door they still check in and out with their number.',
    done: 'The panel is closed.',
    cancel: 'Cancel',
  },
  dismiss: 'Close',

  requests: {
    title: (n) => (n === 1 ? '1 request is waiting for you' : `${n} requests are waiting for you`),
    kind: { leave: 'Leave', sick: 'Sick leave', time: 'Correct the time' },
    days: (n) => (n === 1 ? '' : `${n} days`),
    recorded: 'On record',
    wanted: 'Asked for',
    noRecord: 'nothing',
    noOut: 'no check-out',
    approve: 'Approve',
    decline: 'Decline',
    of: (action, name) => `${action}, ${name}`,
    reason: 'Why? (optional, they will see it)',
    declineDo: 'Decline',
    cancel: 'Cancel',
    approved: 'Approved',
    declined: 'Declined',
  },

  slip: {
    scan: 'Scan this with your phone camera and your panel opens, with your shifts and hours.',
    until: (day) => `Works until ${dayWords(day, 'en')}`,
    signIn: 'Your staff panel',
    who: 'Sign in with',
    password: 'Password',
    door: 'Number for the door',
  },

  panel: {
    title: 'Staff panel',
    lead: 'Your staff see their shifts, hours and leave on their phone. You choose who gets in on the Staff tab.',
    open: 'Open the sign-in page',
    requests: 'Let them ask for leave and corrections',
    requestsHint: 'Requests wait for you on the Today tab; nothing changes until you approve.',
    mails: 'E-mail me about new requests',
    mailsTo: (email) => (email ? `Sent to ${email}.` : 'Sent to the notification address of the business.'),
  },
};

export function accessCopy(locale: PanelLocale): AccessCopy {
  return locale === 'en' ? EN : TR;
}

/** Where somebody stands, in one line. */
export function accessText(access: StaffAccess, locale: PanelLocale): string {
  const { state } = accessCopy(locale);
  return access.state === 'invited' ? state.invited(access.at ? dayWords(businessDay(access.at), locale) : '') : state[access.state];
}

/** The day of a moment at the business, wherever the owner's computer is. */
export const businessDay = (at: string): string => dayKeyInZone(new Date(at), resolveDisplayTimeZone());
