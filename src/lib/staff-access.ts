/**
 * Signing in to the staff panel (CLAUDE.md §69): what a staff member types to
 * say who they are, which passwords are refused, passwords a business can
 * hand out, and where a person on the list stands. Pure and client-safe, so
 * the owner's form, the staff pages and the server ask the same questions.
 */
import { isStaffCode } from '@/lib/attendance';
import { staffPhone } from '@/lib/attendance-phone';
import { isValidEmail } from '@/lib/validations';

// ─── who somebody says they are ───────────────────────────────────────────

export type StaffIdentity = { kind: 'email' | 'phone' | 'code'; value: string };

export const STAFF_EMAIL_MAX = 254;

/** "Ayse@Example.com " → "ayse@example.com"; null = not an address. */
export function staffEmail(raw: string | null | undefined): string | null {
  const email = (raw ?? '').trim().toLowerCase();
  return email && email.length <= STAFF_EMAIL_MAX && isValidEmail(email) ? email : null;
}

/** One field for all three: an e-mail address, a phone number or the number for the door. */
export function readStaffIdentity(raw: string): StaffIdentity | null {
  const text = raw.trim();
  if (text.includes('@')) {
    const value = staffEmail(text);
    return value ? { kind: 'email', value } : null;
  }
  // Four to six digits are never a whole phone number.
  if (isStaffCode(text)) return { kind: 'code', value: text };
  const value = staffPhone(text);
  return value ? { kind: 'phone', value } : null;
}

// ─── passwords ────────────────────────────────────────────────────────────

export const STAFF_PASSWORD_MIN = 8;
/** bcrypt reads 72 bytes; a longer one would be cut without anybody noticing. */
const PASSWORD_MAX_BYTES = 72;

export type PasswordIssue = 'short' | 'long' | 'common' | 'personal';

/** Tried first by whoever guesses; with or without a few digits behind them. */
const COMMON_WORDS = [
  'password',
  'parola',
  'sifre',
  'sifrem',
  'personel',
  'mesai',
  'galatasaray',
  'fenerbahce',
  'besiktas',
  'trabzonspor',
  'istanbul',
  'ankara',
  'izmir',
  'turkiye',
  'seniseviyorum',
  'iloveyou',
  'canim',
  'askim',
  'qwerty',
  'qwertyui',
  'asdfghjk',
  'zxcvbnm',
  '1q2w3e4r',
  'buaze',
];
const COMMON = new RegExp(`^(?:${COMMON_WORDS.join('|')})\\d{0,4}$`);

/** "Şifre 123" → "sifre123": the same password for a guesser. */
const folded = (text: string): string =>
  text
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .replace(/[^a-z0-9]/g, '');

const isRun = (text: string): boolean => {
  const codes = [...text].map((char) => char.charCodeAt(0));
  const step = codes[1] - codes[0];
  return Math.abs(step) <= 1 && codes.every((code, i) => i === 0 || code - codes[i - 1] === step);
};

/** "12341234", "abababab": a short piece written again and again. */
const isRepeated = (text: string): boolean => /^(.{1,4})\1+$/.test(text);

/** What is wrong with a password somebody chose, or null. Length is what counts; there are no rules about signs. */
export function passwordIssue(
  password: string,
  person: { name?: string | null; email?: string | null; phone?: string | null } = {},
): PasswordIssue | null {
  if ([...password].length < STAFF_PASSWORD_MIN) return 'short';
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) return 'long';
  const text = folded(password);
  if (text.length < 4 || isRun(text) || isRepeated(text) || COMMON.test(text)) return 'common';
  const phone = person.phone?.replace(/\D/g, '') ?? '';
  const own = [folded(person.name ?? ''), folded(person.email ?? ''), folded(person.email?.split('@')[0] ?? ''), phone, phone.slice(-10), phone && `0${phone.slice(-10)}`];
  return own.some((part) => part.length >= 4 && part === text) ? 'personal' : null;
}

/**
 * How a password that was handed out is compared: "Limon kale 47", typed with
 * a capital letter or without the dashes, is the same one. People read it
 * from a slip or a message; the phone's keyboard adds the rest.
 */
export function givenPasswordForm(password: string): string {
  return password.toLowerCase().replace(/[\s\-–—_.]+/g, '');
}

/** Everyday words without Turkish letters, so they are typed the same on any keyboard. */
const WORDS =
  'deniz liman kale kalem kitap elma armut kiraz limon nane kekik defne zeytin badem ceviz incir kavun karpuz domates biber patates bulgur simit kahve kakao kaymak peynir tabak bardak fincan tepsi sepet kova merdiven pencere perde lamba fener saat takvim defter silgi cetvel harita pusula bavul valiz gemi tekne yelken kano tren vapur bisiklet araba kamyon tramvay metro rota sokak meydan park bahar nisan temmuz ekim bulut dalga sahil kumsal orman dere nehir tepe vadi yayla fidan yaprak kardelen lale papatya nergis orkide sardunya karanfil begonya kartal leylek penguen kanarya ceylan geyik sincap kirpi panda kaplan aslan zebra koala yunus balina ahtapot mercan inci sedef gitar keman piyano davul nota melodi ritim dans opera tiyatro sahne film kamera resim tuval boya renk mavi beyaz pembe lacivert bordo tavla yapboz balon pota raket kayak ipek keten kadife pamuk yumak terzi makas kemer eldiven ceket palto terlik kristal demir mermer granit seramik bina anahtar kilit zarf posta paket kutu kasa etiket kaptan pilot ressam ozan bakkal manav pastane lokum helva pilav makarna salata omlet mercimek nohut fasulye bezelye havuz iskele durak bilet vagon rampa fren direksiyon pedal koltuk masal roman hikaye dergi gazete radyo telefon tablet ekran klavye'.split(
    ' ',
  );

/** "limon-kale-47": easy to read out and to type. `random(n)` returns a whole number below n; the server passes crypto. */
export function suggestStaffPassword(random: (below: number) => number): string {
  const first = WORDS[random(WORDS.length)];
  let second = WORDS[random(WORDS.length)];
  while (second === first) second = WORDS[random(WORDS.length)];
  return `${first}-${second}-${10 + random(90)}`;
}

// ─── where a person stands ────────────────────────────────────────────────

/** How long an invitation can be used. */
export const INVITE_DAYS = 7;
/** How long the code on the owner's screen can be scanned. */
export const SCREEN_LINK_MINUTES = 15;

/**
 * - `none`    only the number for the door;
 * - `invited` the invitation is on its way;
 * - `expired` nobody used it in time;
 * - `given`   the business handed out a password, not used yet;
 * - `in`      they open their panel.
 */
export type StaffAccessState = 'none' | 'invited' | 'expired' | 'given' | 'in';

export interface StaffAccess {
  state: StaffAccessState;
  /** When they were invited, got the password or signed in for the first time (ISO). */
  at: string | null;
  /** How the invitation went out. */
  via: 'mail' | 'link' | 'qr' | null;
  /** Phones that are signed in right now. */
  phones: number;
  hasPassword: boolean;
}

export const NO_ACCESS: StaffAccess = { state: 'none', at: null, via: null, phones: 0, hasPassword: false };

export function staffAccessOf(
  row: {
    passwordHash: string | null;
    passwordAt: Date | null;
    invitedAt: Date | null;
    invitedVia: string | null;
    joinedAt: Date | null;
    phones: number;
  },
  now: Date,
): StaffAccess {
  const hasPassword = row.passwordHash !== null;
  const base = { via: null, phones: row.phones, hasPassword };
  // Signed in once is not enough: without a phone or a password they cannot open it any more.
  if (row.joinedAt && (row.phones > 0 || hasPassword)) return { ...base, state: 'in', at: row.joinedAt.toISOString() };
  // Invited after a password was handed out: what was done last is what the business waits for.
  const invitedLater = row.invitedAt !== null && row.passwordAt !== null && row.invitedAt > row.passwordAt;
  if (hasPassword && !invitedLater) return { ...base, state: 'given', at: row.passwordAt?.toISOString() ?? null };
  if (row.invitedAt) {
    const via = row.invitedVia === 'mail' || row.invitedVia === 'qr' ? row.invitedVia : 'link';
    const over = now.getTime() - row.invitedAt.getTime() >= INVITE_DAYS * 86_400_000;
    return { ...base, state: over ? 'expired' : 'invited', at: row.invitedAt.toISOString(), via };
  }
  return { ...base, ...NO_ACCESS, phones: row.phones };
}

// ─── the phone, in words ──────────────────────────────────────────────────

/** "iPhone, Safari", so people recognise their phone in the list. Never the whole user agent. */
export function phoneLabel(userAgent: string | null | undefined): string | null {
  const ua = userAgent ?? '';
  const device = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Macintosh|Mac OS X/.test(ua)
            ? 'Mac'
            : /Linux|CrOS/.test(ua)
              ? 'Linux'
              : null;
  if (!device) return null;
  const browser = /Edg(?:e|A|iOS)?\//.test(ua)
    ? 'Edge'
    : /SamsungBrowser\//.test(ua)
      ? 'Samsung Internet'
      : /OPR\/|OPiOS\//.test(ua)
        ? 'Opera'
        : /Firefox\/|FxiOS\//.test(ua)
          ? 'Firefox'
          : /YaBrowser\//.test(ua)
            ? 'Yandex'
            : /Chrome\/|CriOS\//.test(ua)
              ? 'Chrome'
              : /Safari\//.test(ua)
                ? 'Safari'
                : null;
  return browser ? `${device}, ${browser}` : device;
}
