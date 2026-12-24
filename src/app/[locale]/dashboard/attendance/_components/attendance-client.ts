// Requests of the staff hours page (CLAUDE.md §68) and what a refusal means
// to the owner. Every write goes through here.
import type { PanelLocale } from '@/lib/attendance-panel';

export class AttendanceRequestError extends Error {
  constructor(
    readonly code: string,
    readonly data: Record<string, unknown> = {},
  ) {
    super(code);
    this.name = 'AttendanceRequestError';
  }
}

export async function attendanceRequest<T>(
  restaurantId: string,
  path: string,
  init: { method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown; /** Goes through although the page is being left. */ keepalive?: boolean },
): Promise<T> {
  const res = await send(`/api/restaurants/${restaurantId}/attendance/${path}`, {
    method: init.method,
    ...(init.keepalive ? { keepalive: true } : {}),
    ...(init.body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(init.body) }),
  });
  if (!res.ok) throw await refusal(res);
  return (await res.json().catch(() => ({}))) as T;
}

async function send(url: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(url, { cache: 'no-store', ...init });
  } catch {
    throw new AttendanceRequestError('OFFLINE');
  }
}

async function refusal(res: Response): Promise<AttendanceRequestError> {
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const code = typeof data.code === 'string' ? data.code : res.status === 429 ? 'RATE_LIMIT' : res.status === 401 ? 'SIGNED_OUT' : res.status === 403 ? 'FORBIDDEN' : 'DEFAULT';
  return new AttendanceRequestError(code, data);
}

/** Saves the table of a period. A plain download link would say nothing when the server refuses. */
export async function downloadTable(url: string): Promise<void> {
  const res = await send(url);
  if (!res.ok) {
    const { code } = await refusal(res);
    throw new AttendanceRequestError(code in ERRORS && code !== 'DEFAULT' ? code : 'NO_DOWNLOAD');
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'mesai.csv';
  const file = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = file;
  link.download = name;
  link.click();
  // Safari still reads the file after the click.
  window.setTimeout(() => URL.revokeObjectURL(file), 60_000);
}

/**
 * Is the server there? When a refresh fails, Next loads the whole page
 * instead: without a connection that is the browser's error page, and what
 * was on the screen (or typed) is gone.
 */
export async function serverAnswers(): Promise<boolean> {
  if (!navigator.onLine) return false;
  // Safari 15 has no AbortSignal.timeout; there the request just takes as long as it takes.
  return fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout?.(5_000) }).then(
    (res) => res.ok,
    () => false,
  );
}

const ERRORS: Record<string, { tr: string; en: string }> = {
  NOT_SET_UP: { tr: 'Önce çalışma saatlerini kaydedin.', en: 'Save the working hours first.' },
  TOO_MANY_STAFF: { tr: 'En çok 300 personel eklenebilir.', en: 'You can add up to 300 people.' },
  OVERLAP: { tr: 'Bu saatler aynı kişinin başka bir kaydıyla çakışıyor.', en: 'These times overlap another record of the same person.' },
  CHANGED: {
    tr: 'Bu kayıt siz düzenlerken değişti. Güncel saatlere bakıp düzeltmenizi yeniden yapın.',
    en: 'This record changed while you were editing. Look at the current times and make your correction again.',
  },
  BAD_DAY: { tr: 'Bu gün, kişinin kayıtlarıyla uyuşmuyor. Başka bir gün seçin.', en: 'This day does not fit the records of this person. Choose another day.' },
  IN_FUTURE: { tr: 'Henüz gelmemiş bir saat yazılamaz.', en: 'A time that has not come yet cannot be entered.' },
  BAD_TIMES: { tr: 'Giriş ve çıkış saatini kontrol edin.', en: 'Check the times in and out.' },
  BAD_SHIFT: { tr: 'Her vardiyanın adını ve saatlerini yazın.', en: 'Enter a name and the hours of every shift.' },
  INVALID_NAME: { tr: 'Personelin adını yazın.', en: 'Enter the name of the person.' },
  INVALID_PHONE: { tr: 'Telefon numarasını kontrol edin.', en: 'Check the phone number.' },
  INVALID_EMAIL: { tr: 'E-posta adresini kontrol edin.', en: 'Check the e-mail address.' },
  EMAIL_TAKEN: { tr: 'Bu e-posta listede başka birinde var. Herkesin kendi adresi olmalı.', en: 'Somebody else on the list has this e-mail address. Everybody needs their own.' },
  NO_EMAIL: { tr: 'Önce kişinin e-postasını yazın.', en: 'Enter the e-mail address of the person first.' },
  MAIL_NOT_SENT: { tr: 'E-posta gönderilemedi. Bağlantıyı kendiniz gönderebilirsiniz.', en: 'The e-mail could not be sent. You can send the link yourself.' },
  TOO_MANY_MAILS: { tr: 'Bu adrese bugün yeterince e-posta gitti. Bağlantıyı kendiniz gönderebilirsiniz.', en: 'This address has had enough e-mails today. You can send the link yourself.' },
  WEAK_PASSWORD: { tr: 'Bu şifre çok kısa ya da kolay tahmin edilir. En az 8 karakter, birkaç kelime yazın.', en: 'This password is too short or too easy to guess. Use at least 8 characters, a few words.' },
  ANSWERED: { tr: 'Bu istek bu arada yanıtlanmış ya da geri çekilmiş.', en: 'This request has been answered or taken back in the meantime.' },
  STAFF_GONE: { tr: 'Bu kişi artık listede değil. Sayfayı yenileyin.', en: 'This person is no longer on the list. Reload the page.' },
  NOT_FOUND: { tr: 'Bu kayıt bulunamadı, silinmiş olabilir. Sayfayı yenileyin.', en: 'This record was not found, it may have been deleted. Reload the page.' },
  ATTENDANCE_DISABLED: { tr: 'Mesai takibi bu işletmede kapalı.', en: 'Staff hours are off for this business.' },
  FORBIDDEN: { tr: 'Bunu yapma yetkiniz yok.', en: 'You are not allowed to do this.' },
  SIGNED_OUT: { tr: 'Oturumunuz kapanmış. Yeniden giriş yapın.', en: 'You have been signed out. Sign in again.' },
  RATE_LIMIT: { tr: 'Çok hızlı denediniz. Bir dakika sonra tekrar deneyin.', en: 'Too many tries. Try again in a minute.' },
  OFFLINE: { tr: 'Bağlantı yok. İnternetinizi kontrol edip tekrar deneyin.', en: 'No connection. Check your internet and try again.' },
  NO_DOWNLOAD: { tr: 'Tablo indirilemedi. Tekrar deneyin.', en: 'The table could not be downloaded. Try again.' },
  DEFAULT: { tr: 'Kaydedilemedi. Tekrar deneyin.', en: 'Could not save. Try again.' },
};

export function attendanceErrorText(err: unknown, locale: PanelLocale): string {
  const code = err instanceof AttendanceRequestError ? err.code : 'DEFAULT';
  return (ERRORS[code] ?? ERRORS.DEFAULT)[locale];
}
