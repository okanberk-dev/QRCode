/**
 * Sentences about staff that more than one place says (CLAUDE.md §68, §69):
 * the message that carries somebody's way in, days as words. Pure and
 * client-safe: the panel, the staff pages and the mails read them here.
 */
export type StaffWordsLocale = 'tr' | 'en';

// ─── days ─────────────────────────────────────────────────────────────────

/** "24 Aralık", with the year when it is another one. */
export function dayWords(day: string, locale: StaffWordsLocale, options: { weekday?: boolean } = {}): string {
  // A day key has no time zone: read and written in UTC it stays the same day.
  const date = new Date(`${day}T00:00:00Z`);
  const thisYear = day.startsWith(String(new Date().getUTCFullYear()));
  return new Intl.DateTimeFormat(locale === 'tr' ? 'tr-TR' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    ...(options.weekday ? { weekday: 'long' } : {}),
    ...(thisYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  }).format(date);
}

/** "29 Ekim", "24 – 25 Aralık", "31 Aralık – 1 Ocak 2027". */
export function rangeWords({ from, to }: { from: string; to: string }, locale: StaffWordsLocale): string {
  if (from === to) return dayWords(from, locale);
  const first = from.slice(0, 7) === to.slice(0, 7) ? String(Number(from.slice(8))) : dayWords(from, locale);
  return `${first} – ${dayWords(to, locale)}`;
}

// ─── the way in, sent to its owner ────────────────────────────────────────

/** "Örnek Kafe'de", "Bistro Park'ta": the suffix follows the last vowel and the last consonant. */
export function inBusiness(name: string): string {
  const word = name.trim().toLocaleLowerCase('tr');
  const last = word.at(-1) ?? '';
  const vowel = [...word].reverse().find((letter) => 'aıoueiöü'.includes(letter));
  // A name that ends in a digit or a sign has no safe suffix.
  if (!vowel || !/\p{L}/u.test(last)) return `${name.trim()} işletmesinde`;
  return `${name.trim()}'${'fstkçşhp'.includes(last) ? 't' : 'd'}${'aıou'.includes(vowel) ? 'a' : 'e'}`;
}

export const firstNameOf = (name: string): string => name.trim().split(/\s+/)[0] ?? '';

/** "Ayşe Nur Yılmaz" → "AY": the first and the last name. */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return [parts[0], parts.length > 1 ? parts.at(-1) : undefined].map((part) => (part ? [...part][0].toLocaleUpperCase('tr') : '')).join('');
}

/** How somebody gets in: with a link, with a password they were given, or only with their number at the door. */
export type WayIn =
  | { kind: 'link'; url: string }
  /** `who` is what they type: their phone, address or number. */
  | { kind: 'password'; url: string; who: string; password: string }
  | { kind: 'number' };

/** The message the business sends over WhatsApp, or copies into any other chat. */
export function inviteMessage(person: { name: string; code: string }, businessName: string, locale: StaffWordsLocale, way: WayIn = { kind: 'number' }): string {
  const first = firstNameOf(person.name);
  const business = businessName.trim();
  if (locale === 'tr') {
    const at = inBusiness(business);
    if (way.kind === 'number') {
      return `Merhaba ${first}, ${at} giriş çıkışlar artık kapıdaki QR kodla yapılıyor. Personel numaranız: ${person.code}. Kapıdaki kodu telefonunuzun kamerasıyla okutun, numaranızı bir kez yazın.`;
    }
    const lead = `Merhaba ${first}, ${at} vardiyalarınız ve çalışma saatleriniz artık telefonunuzda.`;
    const door = `Kapıdaki QR kod için numaranız: ${person.code}`;
    return way.kind === 'link'
      ? `${lead} Bu bağlantıyı açıp başlayın, uygulama indirmeniz gerekmez:\n${way.url}\n\nBağlantı size özeldir, 7 gün geçerlidir. ${door}`
      : `${lead} Bu sayfadan girin:\n${way.url}\n\nGiriş: ${way.who}\nŞifre: ${way.password}\n${door}`;
  }
  if (way.kind === 'number') {
    return `Hello ${first}, at ${business} you now check in and out with the QR code at the door. Your staff number is ${person.code}. Scan the code at the door with your phone camera and type your number once.`;
  }
  const lead = `Hello ${first}, your shifts and hours at ${business} are now on your phone.`;
  const door = `Your number for the QR code at the door: ${person.code}`;
  return way.kind === 'link'
    ? `${lead} Open this link to begin, there is no app to install:\n${way.url}\n\nThe link is only for you and works for 7 days. ${door}`
    : `${lead} Sign in here:\n${way.url}\n\nSign in with: ${way.who}\nPassword: ${way.password}\n${door}`;
}

/** Opens WhatsApp with the message; without a number it asks whom to send it to. */
export function whatsAppLink(phone: string | null, message: string): string {
  return `https://wa.me/${(phone ?? '').replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
}
