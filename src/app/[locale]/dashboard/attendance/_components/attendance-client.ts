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
  init: { method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown },
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/restaurants/${restaurantId}/attendance/${path}`, {
      method: init.method,
      cache: 'no-store',
      ...(init.body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(init.body) }),
    });
  } catch {
    throw new AttendanceRequestError('OFFLINE');
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.ok) return data as T;
  const code = typeof data.code === 'string' ? data.code : res.status === 429 ? 'RATE_LIMIT' : res.status === 401 ? 'SIGNED_OUT' : res.status === 403 ? 'FORBIDDEN' : 'DEFAULT';
  throw new AttendanceRequestError(code, data);
}

const ERRORS: Record<string, { tr: string; en: string }> = {
  NOT_SET_UP: { tr: 'Önce çalışma saatlerini kaydedin.', en: 'Save the working hours first.' },
  CODE_TAKEN: { tr: 'Bu numara başka bir personelde. Yeniden deneyin.', en: 'Someone else has this number. Try again.' },
  TOO_MANY_STAFF: { tr: 'En çok 300 personel eklenebilir.', en: 'You can add up to 300 people.' },
  OVERLAP: { tr: 'Bu saatler aynı kişinin başka bir kaydıyla çakışıyor.', en: 'These times overlap another record of the same person.' },
  IN_FUTURE: { tr: 'Henüz gelmemiş bir saat yazılamaz.', en: 'A time that has not come yet cannot be entered.' },
  BAD_TIMES: { tr: 'Giriş ve çıkış saatini kontrol edin.', en: 'Check the times in and out.' },
  INVALID_NAME: { tr: 'Personelin adını yazın.', en: 'Enter the name of the person.' },
  INVALID_PHONE: { tr: 'Telefon numarasını kontrol edin.', en: 'Check the phone number.' },
  NOT_FOUND: { tr: 'Bu kayıt bulunamadı, silinmiş olabilir. Sayfayı yenileyin.', en: 'This record was not found, it may have been deleted. Reload the page.' },
  ATTENDANCE_DISABLED: { tr: 'Mesai takibi bu işletmede kapalı.', en: 'Staff hours are off for this business.' },
  FORBIDDEN: { tr: 'Bunu yapma yetkiniz yok.', en: 'You are not allowed to do this.' },
  SIGNED_OUT: { tr: 'Oturumunuz kapanmış. Yeniden giriş yapın.', en: 'You have been signed out. Sign in again.' },
  RATE_LIMIT: { tr: 'Çok hızlı denediniz. Bir dakika sonra tekrar deneyin.', en: 'Too many tries. Try again in a minute.' },
  OFFLINE: { tr: 'Bağlantı yok. İnternetinizi kontrol edip tekrar deneyin.', en: 'No connection. Check your internet and try again.' },
  DEFAULT: { tr: 'Kaydedilemedi. Tekrar deneyin.', en: 'Could not save. Try again.' },
};

export function attendanceErrorText(err: unknown, locale: PanelLocale): string {
  const code = err instanceof AttendanceRequestError ? err.code : 'DEFAULT';
  return (ERRORS[code] ?? ERRORS.DEFAULT)[locale];
}
