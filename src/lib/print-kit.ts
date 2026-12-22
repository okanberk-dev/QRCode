// Print kit of the QR page (CLAUDE.md §66): table tent, table card,
// stickers and check-presenter cards, laid out on A4 for home printers.
// Pure and client-safe; the dialog renders the sheets and the browser prints
// them (vector QR, the panel's own font).
//
// Content rules:
//   - the rating QR is the owner's own QR (same link, same colours);
//   - an optional menu QR and an optional Wi-Fi QR sit NEXT to it: the Wi-Fi
//     is never conditional on a rating (Google bans review incentives);
//   - the default wording asks for a rating, never for a star count.

export type PrintKitLocale = 'tr' | 'en';

export type PrintKitFormat = 'table_tent' | 'stand_card' | 'sticker' | 'check_card';

export interface PrintKitFormatSpec {
  id: PrintKitFormat;
  /** One cell (mm). The table tent's cell is one face of the folded sheet. */
  cellW: number;
  cellH: number;
  cols: number;
  rows: number;
  /** Cells per A4 sheet (the tent has 2 faces of the same card). */
  perSheet: number;
  /** Room for the menu / Wi-Fi QR codes next to the rating QR. */
  extras: boolean;
  label: Record<PrintKitLocale, string>;
  size: Record<PrintKitLocale, string>;
  use: Record<PrintKitLocale, string>;
}

export const A4 = { w: 210, h: 297 } as const;

export const PRINT_KIT_FORMATS: Record<PrintKitFormat, PrintKitFormatSpec> = {
  table_tent: {
    id: 'table_tent',
    cellW: 210,
    cellH: 148.5,
    cols: 1,
    rows: 2,
    perSheet: 1,
    extras: true,
    label: { tr: 'Masa üçgeni', en: 'Table tent' },
    size: { tr: 'A4, ortadan katlanır', en: 'A4, folded in half' },
    use: { tr: 'Masaya iki yüzü görünecek şekilde konur.', en: 'Stands on the table, readable from both sides.' },
  },
  stand_card: {
    id: 'stand_card',
    cellW: 105,
    cellH: 148.5,
    cols: 2,
    rows: 2,
    perSheet: 4,
    extras: true,
    label: { tr: 'Masa kartı', en: 'Table card' },
    size: { tr: 'A6, sayfada 4 adet', en: 'A6, 4 per sheet' },
    use: { tr: 'A6 akrilik standa ya da menülüğe girer.', en: 'Fits an A6 acrylic stand or menu holder.' },
  },
  sticker: {
    id: 'sticker',
    cellW: 60,
    cellH: 60,
    cols: 3,
    rows: 4,
    perSheet: 12,
    extras: false,
    label: { tr: 'Çıkartma', en: 'Sticker' },
    size: { tr: '6 × 6 cm, sayfada 12 adet', en: '6 × 6 cm, 12 per sheet' },
    use: { tr: 'Kasaya, vitrine ya da paket servis poşetine yapıştırılır.', en: 'For the counter, the window or takeaway bags.' },
  },
  check_card: {
    id: 'check_card',
    cellW: 85,
    cellH: 55,
    cols: 2,
    rows: 5,
    perSheet: 10,
    extras: false,
    label: { tr: 'Adisyon kabı kartı', en: 'Check presenter card' },
    size: { tr: 'Kartvizit boyu, sayfada 10 adet', en: 'Business card size, 10 per sheet' },
    use: { tr: 'Hesapla birlikte adisyon kabına konur.', en: 'Goes in the check presenter with the bill.' },
  },
};

export const PRINT_KIT_FORMAT_ORDER: PrintKitFormat[] = ['table_tent', 'stand_card', 'sticker', 'check_card'];

export function isPrintKitFormat(value: unknown): value is PrintKitFormat {
  return typeof value === 'string' && value in PRINT_KIT_FORMATS;
}

/**
 * Which card goes in which cell, sheet by sheet. One code fills its sheet
 * with copies; several codes are printed once each, in order.
 */
export function kitSheets(format: PrintKitFormat, count: number): number[][] {
  const { perSheet } = PRINT_KIT_FORMATS[format];
  if (count <= 0) return [];
  if (count === 1) return [Array.from({ length: perSheet }, () => 0)];
  const sheets: number[][] = [];
  for (let start = 0; start < count; start += perSheet) {
    sheets.push(Array.from({ length: Math.min(perSheet, count - start) }, (_, i) => start + i));
  }
  return sheets;
}

/** Margins (mm) that centre a format's grid on the A4 sheet. */
export function sheetMargins(format: PrintKitFormat): { x: number; y: number } {
  const f = PRINT_KIT_FORMATS[format];
  return {
    x: Math.max(0, (A4.w - f.cols * f.cellW) / 2),
    y: Math.max(0, (A4.h - f.rows * f.cellH) / 2),
  };
}

// ─── wording ─────────────────────────────────────────────────────────────

export const PRINT_KIT_HEADLINE_MAX = 40;
export const PRINT_KIT_SUBLINE_MAX = 70;

export function defaultHeadline(locale: PrintKitLocale): string {
  return locale === 'tr' ? 'Deneyiminizi puanlayın' : 'Rate your visit';
}

export function defaultSubline(locale: PrintKitLocale): string {
  return locale === 'tr' ? 'Telefonunuzun kamerasıyla okutun.' : 'Scan with your phone camera.';
}

/**
 * Card wording the kit refuses: asking for a star count or tying a reward to
 * a review (Google bans both). Returns a reason key, or null when fine.
 */
export function printKitWordingIssue(text: string): 'stars' | 'reward' | null {
  const t = text.toLocaleLowerCase('tr-TR');
  if (/\b5\s*(★|yıldız|yildiz|star)|beş yıldız|five[- ]star/.test(t)) return 'stars';
  // A reward word alone is fine ("Ücretsiz Wi-Fi"); next to a rating / review
  // word it reads as "rate us and get…".
  const reward = /(indirim|hediye|ikram|kupon|bedava|ücretsiz|free|discount|gift|coupon|reward|ödül)/.test(t);
  const review = /(yorum|puan|değerlendir|degerlendir|review|rate|rating)/.test(t);
  if (reward && review) return 'reward';
  return null;
}

export function clampText(value: string, max: number): string {
  return value.replace(/\s+/g, ' ').trimStart().slice(0, max);
}

// ─── Wi-Fi QR ────────────────────────────────────────────────────────────

export type WifiSecurity = 'WPA' | 'WEP' | 'nopass';

export interface WifiSettings {
  ssid: string;
  password: string;
  security: WifiSecurity;
  hidden: boolean;
}

/** Escapes `\ ; , : "` as the Wi-Fi QR format (ZXing "WIFI:") requires. */
export function escapeWifiValue(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

/** Payload phones read as "join this network". */
export function wifiQrPayload(wifi: WifiSettings): string {
  const parts = [`T:${wifi.security}`, `S:${escapeWifiValue(wifi.ssid)}`];
  if (wifi.security !== 'nopass') parts.push(`P:${escapeWifiValue(wifi.password)}`);
  if (wifi.hidden) parts.push('H:true');
  return `WIFI:${parts.join(';')};;`;
}

export type WifiIssue = 'ssid_missing' | 'ssid_long' | 'password_missing' | 'password_wpa' | 'password_wep';

export function validateWifi(wifi: WifiSettings): WifiIssue | null {
  const ssid = wifi.ssid.trim();
  if (!ssid) return 'ssid_missing';
  if (new TextEncoder().encode(ssid).length > 32) return 'ssid_long';
  if (wifi.security === 'nopass') return null;
  if (!wifi.password) return 'password_missing';
  if (wifi.security === 'WPA' && (wifi.password.length < 8 || wifi.password.length > 63)) return 'password_wpa';
  if (wifi.security === 'WEP' && ![5, 10, 13, 26].includes(wifi.password.length)) return 'password_wep';
  return null;
}

export function wifiIssueText(issue: WifiIssue, locale: PrintKitLocale): string {
  const tr = locale === 'tr';
  switch (issue) {
    case 'ssid_missing':
      return tr ? 'Ağ adını yazın.' : 'Enter the network name.';
    case 'ssid_long':
      return tr ? 'Ağ adı en çok 32 karakter olabilir.' : 'The network name can be 32 characters at most.';
    case 'password_missing':
      return tr ? 'Şifreyi yazın ya da “Şifresiz” seçin.' : 'Enter the password or choose “Open network”.';
    case 'password_wpa':
      return tr ? 'WPA şifresi 8 ile 63 karakter arasında olur.' : 'A WPA password has 8 to 63 characters.';
    case 'password_wep':
      return tr ? 'WEP şifresi 5, 10, 13 ya da 26 karakter olur.' : 'A WEP key has 5, 10, 13 or 26 characters.';
  }
}

// ─── QR matrix → SVG path (no innerHTML) ─────────────────────────────────

/** Minimal shape of `QRCode.create()` the path builder needs. */
export interface QrMatrix {
  size: number;
  get: (row: number, col: number) => boolean | number;
}

/**
 * One SVG path for the dark modules (1 unit per module, quiet zone added by
 * the caller's viewBox). Horizontal runs are merged to keep the path short.
 */
export function qrMatrixPath(matrix: QrMatrix, quiet = 2): { d: string; size: number } {
  const n = matrix.size;
  let d = '';
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!matrix.get(r, c)) {
        c++;
        continue;
      }
      let end = c;
      while (end + 1 < n && matrix.get(r, end + 1)) end++;
      d += `M${c + quiet} ${r + quiet}h${end - c + 1}v1h-${end - c + 1}z`;
      c = end + 1;
    }
  }
  return { d, size: n + quiet * 2 };
}

// ─── saved settings (this browser only) ──────────────────────────────────

export interface PrintKitSaved {
  format: PrintKitFormat;
  headline: string;
  subline: string;
  /** "Masa 4" on the card, so the right card reaches the right table. */
  showLabel: boolean;
  includeMenu: boolean;
  includeWifi: boolean;
  showWifiPassword: boolean;
  wifi: WifiSettings;
}

export function printKitStorageKey(restaurantId: string): string {
  return `buaze:print-kit:${restaurantId}`;
}

export function defaultPrintKit(locale: PrintKitLocale): PrintKitSaved {
  return {
    format: 'stand_card',
    headline: defaultHeadline(locale),
    subline: defaultSubline(locale),
    showLabel: true,
    includeMenu: true,
    includeWifi: false,
    showWifiPassword: true,
    wifi: { ssid: '', password: '', security: 'WPA', hidden: false },
  };
}

/** Reads a saved kit defensively (old or edited storage never breaks the dialog). */
export function readPrintKit(raw: string | null, locale: PrintKitLocale): PrintKitSaved {
  const base = defaultPrintKit(locale);
  if (!raw) return base;
  try {
    const v = JSON.parse(raw) as Partial<PrintKitSaved> & { wifi?: Partial<WifiSettings> };
    const wifi: Partial<WifiSettings> = v.wifi ?? {};
    const security: WifiSecurity =
      wifi.security === 'WEP' || wifi.security === 'nopass' || wifi.security === 'WPA' ? wifi.security : 'WPA';
    return {
      format: isPrintKitFormat(v.format) ? v.format : base.format,
      headline: typeof v.headline === 'string' ? clampText(v.headline, PRINT_KIT_HEADLINE_MAX) : base.headline,
      subline: typeof v.subline === 'string' ? clampText(v.subline, PRINT_KIT_SUBLINE_MAX) : base.subline,
      showLabel: typeof v.showLabel === 'boolean' ? v.showLabel : base.showLabel,
      includeMenu: typeof v.includeMenu === 'boolean' ? v.includeMenu : base.includeMenu,
      includeWifi: typeof v.includeWifi === 'boolean' ? v.includeWifi : base.includeWifi,
      showWifiPassword: typeof v.showWifiPassword === 'boolean' ? v.showWifiPassword : base.showWifiPassword,
      wifi: {
        ssid: typeof wifi.ssid === 'string' ? wifi.ssid.slice(0, 64) : '',
        password: typeof wifi.password === 'string' ? wifi.password.slice(0, 64) : '',
        security,
        hidden: wifi.hidden === true,
      },
    };
  } catch {
    return base;
  }
}
