'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Info, Loader2, Plus, Printer } from 'lucide-react';
import { APSwitch, Field, Modal, PulseSelect } from '@/components/ui';
import { ensureScannableDark, normaliseHex } from '@/lib/qr-colors';
import { SITE_URL } from '@/lib/site';
import {
  PRINT_KIT_FORMATS,
  PRINT_KIT_FORMAT_ORDER,
  PRINT_KIT_HEADLINE_MAX,
  PRINT_KIT_SUBLINE_MAX,
  clampText,
  defaultHeadline,
  kitSheets,
  printKitStorageKey,
  printKitWordingIssue,
  qrMatrixPath,
  readPrintKit,
  validateWifi,
  wifiIssueText,
  wifiQrPayload,
  type PrintKitSaved,
  type QrMatrix,
  type WifiSecurity,
} from '@/lib/print-kit';
import { KitCard, KitPrintout, type KitCardData, type KitQr } from './PrintKitSheets';

export interface PrintKitTarget {
  id: string;
  /** What the code is called ("Masa 4"); null for the general code. */
  label: string | null;
  qrUrl: string;
  darkColor?: string | null;
  lightColor?: string | null;
}

export interface PrintKitRestaurant {
  id: string;
  name: string;
  slug: string;
  primaryColor?: string | null;
  /** Public menu is on and published: the menu QR can be added. */
  menuAvailable: boolean;
}

interface PrintKitDialogProps {
  /** One code fills a sheet with copies; several are printed once each. */
  targets: PrintKitTarget[];
  restaurant: PrintKitRestaurant;
  locale: 'tr' | 'en';
  onClose: () => void;
  /** After the print dialog closes (the owner printed or saved a PDF). */
  onPrinted?: () => void;
}

type QrModule = { create: (text: string, opts: { errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H' }) => { modules: QrMatrix } };

const INK = '#111110';
const MM = 3.7795; // px per mm at 96 dpi
const PRINT_HOST_ID = 'bz-print-kit';
const PRINT_STYLE_ID = 'bz-print-kit-style';

const PRINT_CSS = `
@page { size: A4 portrait; margin: 0; }
@media screen { #${PRINT_HOST_ID} { position: fixed; left: -10000px; top: 0; } }
@media print {
  html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; height: auto !important; min-height: 0 !important; overflow: visible !important; }
  body > *:not(#${PRINT_HOST_ID}) { display: none !important; }
  #${PRINT_HOST_ID} { display: block !important; position: static !important; }
  #${PRINT_HOST_ID} * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}`;

function drawQr(lib: QrModule, text: string): { d: string; size: number } | null {
  try {
    return qrMatrixPath(lib.create(text, { errorCorrectionLevel: 'M' }).modules);
  } catch {
    return null;
  }
}

function loadSaved(restaurantId: string, locale: 'tr' | 'en'): PrintKitSaved {
  try {
    return readPrintKit(window.localStorage.getItem(printKitStorageKey(restaurantId)), locale);
  } catch {
    return readPrintKit(null, locale);
  }
}

/** "20 kart, 5 A4 sayfa. Kesim çizgileri var." */
function sheetLine(format: PrintKitSaved['format'], count: number, sheets: number, tr: boolean): string {
  if (count === 0) return '';
  const { perSheet } = PRINT_KIT_FORMATS[format];
  if (format === 'table_tent') {
    const fold = tr
      ? 'A4 kâğıdın iki yarısına aynı yüz basılır; ortadan katlayıp masaya koyun.'
      : 'Both halves of the A4 sheet get the same face; fold it in the middle.';
    if (count === 1) return fold;
    return tr ? `${count} masa için ${sheets} A4 sayfa. ${fold}` : `${sheets} A4 sheets for ${count} tables. ${fold}`;
  }
  if (count === 1) {
    return tr ? `Bir A4 sayfada ${perSheet} adet, kesim çizgileriyle.` : `${perSheet} per A4 sheet, with cut lines.`;
  }
  return tr
    ? `Her koddan bir adet, toplam ${sheets} A4 sayfa, kesim çizgileriyle.`
    : `One of each code, ${sheets} A4 ${sheets === 1 ? 'sheet' : 'sheets'} in total, with cut lines.`;
}

/**
 * Prints the owner's codes on table tents, A6 table cards, stickers or
 * check-presenter cards, optionally with a menu QR and a Wi-Fi QR next to
 * them. Everything is drawn in the browser (vector QR, the panel font) and
 * printed with the browser's dialog, which can also save a PDF. Settings,
 * the Wi-Fi password included, stay in this browser only.
 */
export function PrintKitDialog({ targets, restaurant, locale, onClose, onPrinted }: PrintKitDialogProps) {
  const tr = locale === 'tr';
  const many = targets.length > 1;
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(() => new Set());
  const [kit, setKit] = useState<PrintKitSaved>(() => loadSaved(restaurant.id, locale));
  const [qrLib, setQrLib] = useState<QrModule | null>(null);
  const [libError, setLibError] = useState(false);
  const [printHost, setPrintHost] = useState<HTMLElement | null>(null);
  // Latest callback without re-running the print effect on every parent render.
  const onPrintedRef = useRef(onPrinted);
  onPrintedRef.current = onPrinted;

  useEffect(() => {
    let cancelled = false;
    import('qrcode')
      .then((mod) => {
        if (!cancelled) setQrLib((mod.default ?? mod) as unknown as QrModule);
      })
      .catch(() => {
        if (!cancelled) setLibError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Remember the choices for the next print of this business.
  useEffect(() => {
    try {
      window.localStorage.setItem(printKitStorageKey(restaurant.id), JSON.stringify(kit));
    } catch {
      /* storage blocked */
    }
  }, [kit, restaurant.id]);

  const spec = PRINT_KIT_FORMATS[kit.format];
  const picked = useMemo(() => targets.filter((t) => !skipped.has(t.id)), [targets, skipped]);
  const hasLabels = targets.some((t) => t.label);
  const accent = normaliseHex(restaurant.primaryColor ?? '') ?? INK;
  const menuUrl = restaurant.menuAvailable ? `${SITE_URL}/menu/${restaurant.slug}?source=qr` : null;
  const wifiIssue = kit.includeWifi && spec.extras ? validateWifi(kit.wifi) : null;
  const wordingIssue = printKitWordingIssue(`${kit.headline} ${kit.subline}`);

  // The code shapes, apart from the wording: typing a headline must not
  // redraw sixty codes.
  const codes = useMemo(() => {
    if (!qrLib) return null;
    return picked.flatMap((t) => {
      const light = normaliseHex(t.lightColor ?? '') ?? '#FFFFFF';
      const dark = ensureScannableDark(t.darkColor ?? INK, light).color;
      const shape = drawQr(qrLib, t.qrUrl);
      return shape ? [{ label: t.label, rating: { ...shape, dark, light } as KitQr }] : [];
    });
  }, [qrLib, picked]);
  const wifiPayload =
    spec.extras && kit.includeWifi && !wifiIssue ? wifiQrPayload({ ...kit.wifi, ssid: kit.wifi.ssid.trim() }) : null;
  const wifiShape = useMemo(() => (qrLib && wifiPayload ? drawQr(qrLib, wifiPayload) : null), [qrLib, wifiPayload]);
  const showMenu = spec.extras && kit.includeMenu;
  const menuShape = useMemo(() => (qrLib && menuUrl && showMenu ? drawQr(qrLib, menuUrl) : null), [qrLib, menuUrl, showMenu]);

  const cards: KitCardData[] | null = codes
    ? codes.map(({ label, rating }) => ({
        locale,
        businessName: restaurant.name,
        label: kit.showLabel ? label : null,
        headline: kit.headline.trim() || defaultHeadline(locale),
        subline: kit.subline.trim(),
        accent,
        rating,
        menu: menuShape ? { ...menuShape, dark: rating.dark, light: rating.light } : null,
        wifi: wifiShape
          ? {
              qr: { ...wifiShape, dark: rating.dark, light: rating.light },
              ssid: kit.wifi.ssid.trim(),
              password: kit.showWifiPassword && kit.wifi.security !== 'nopass' ? kit.wifi.password : null,
            }
          : null,
      }))
    : null;
  const data = cards?.[0] ?? null;
  const sheetCount = kitSheets(kit.format, picked.length).length;

  // Print: render the sheet into a body-level host, hide everything else
  // for print, open the dialog, clean up afterwards.
  useEffect(() => {
    if (!printHost) return;
    let done = false;
    const style = document.createElement('style');
    style.id = PRINT_STYLE_ID;
    style.textContent = PRINT_CSS;
    document.head.appendChild(style);
    const cleanup = () => {
      if (done) return;
      done = true;
      style.remove();
      printHost.remove();
      setPrintHost(null);
      onPrintedRef.current?.();
    };
    window.addEventListener('afterprint', cleanup, { once: true });
    const raf = window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => {
        window.print();
        // Browsers without `afterprint` (or a blocked dialog): clean up anyway.
        window.setTimeout(cleanup, 60_000);
      }),
    );
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('afterprint', cleanup);
      if (!done) {
        done = true;
        style.remove();
        printHost.remove();
      }
    };
  }, [printHost]);

  const startPrint = () => {
    if (!data || wifiIssue || wordingIssue || printHost) return;
    const host = document.createElement('div');
    host.id = PRINT_HOST_ID;
    document.body.appendChild(host);
    setPrintHost(host);
  };

  const update = (patch: Partial<PrintKitSaved>) => setKit((prev) => ({ ...prev, ...patch }));
  const updateWifi = (patch: Partial<PrintKitSaved['wifi']>) => setKit((prev) => ({ ...prev, wifi: { ...prev.wifi, ...patch } }));

  // Preview scale: one card, fitted into the preview pane.
  const maxW = 330;
  const maxH = 360;
  const scale = Math.min(1.35, maxW / (spec.cellW * MM), maxH / (spec.cellH * MM));
  const previewW = Math.round(spec.cellW * MM * scale);
  const previewH = Math.round(spec.cellH * MM * scale);

  const wordingText =
    wordingIssue === 'stars'
      ? tr
        ? 'Kartta yıldız sayısı istenemez (ör. “5 yıldız verin”). Google bunu yasaklar.'
        : 'The card cannot ask for a star count (e.g. “give us 5 stars”). Google forbids it.'
      : wordingIssue === 'reward'
        ? tr
          ? 'Puan ya da yorum karşılığında indirim, ikram veya hediye vaat edilemez. Google bunu yasaklar.'
          : 'A discount, treat or gift in return for a rating or review is not allowed. Google forbids it.'
        : null;

  return (
    <Modal
      title={
        many
          ? tr
            ? `${targets.length} kodu yazdır`
            : `Print ${targets.length} codes`
          : tr
            ? 'Masa kartı ve çıkartma'
            : 'Table cards and stickers'
      }
      onClose={onClose}
      size={940}
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="hidden text-[12px] leading-[1.5] text-[#737373] sm:block">
            {tr
              ? 'Yazdırma penceresinde kâğıt A4, ölçek %100 olsun. “PDF olarak kaydet” ile dosya da alabilirsiniz.'
              : 'In the print dialog use A4 paper at 100 % scale. “Save as PDF” gives you a file.'}
          </p>
          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={onClose} className="bz-btn min-h-[44px] flex-1 sm:min-h-[38px] sm:flex-none">
              {tr ? 'Vazgeç' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={startPrint}
              disabled={!data || Boolean(wifiIssue) || Boolean(wordingIssue) || Boolean(printHost)}
              className="bz-btn-primary inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 sm:min-h-[38px] sm:flex-none disabled:opacity-60"
            >
              {printHost ? <Loader2 size={15} className="animate-spin" /> : <Printer size={15} aria-hidden="true" />}
              {tr ? 'Yazdır' : 'Print'}
            </button>
          </div>
        </div>
      }
    >
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
        <div className="min-w-0 space-y-5">
          {many && (
            <fieldset>
              <legend className="mb-2 flex w-full items-baseline justify-between gap-3 text-[14px] font-medium text-pn-ink">
                {tr ? 'Basılacak kodlar' : 'Codes to print'}
                <button
                  type="button"
                  onClick={() => setSkipped(skipped.size > 0 ? new Set() : new Set(targets.map((t) => t.id)))}
                  className="rounded-full text-[13px] font-normal text-[#525252] underline underline-offset-2 hover:text-pn-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
                >
                  {skipped.size > 0 ? (tr ? 'Hepsini seç' : 'Select all') : tr ? 'Seçimi kaldır' : 'Clear selection'}
                </button>
              </legend>
              <div className="flex max-h-[132px] flex-wrap gap-1.5 overflow-y-auto overscroll-contain p-0.5">
                {targets.map((t) => {
                  const on = !skipped.has(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setSkipped((prev) => {
                          const next = new Set(prev);
                          if (on) next.add(t.id);
                          else next.delete(t.id);
                          return next;
                        })
                      }
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent max-sm:min-h-[44px] ${
                        on ? 'bg-pn-accent-soft font-medium text-pn-ink' : 'bg-[#F6F6F6] text-[#737373] hover:text-pn-ink'
                      }`}
                    >
                      {on ? <Check size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                      {t.label ?? (tr ? 'Genel kod' : 'General code')}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          <fieldset>
            <legend className="mb-2 text-[14px] font-medium text-pn-ink">{tr ? 'Ne basılacak?' : 'What to print'}</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PRINT_KIT_FORMAT_ORDER.map((id) => {
                const f = PRINT_KIT_FORMATS[id];
                const selected = kit.format === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => update({ format: id })}
                    className={`flex flex-col justify-start rounded-[18px] p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent ${
                      selected ? 'bg-pn-accent-soft ring-2 ring-pn-accent' : 'bg-[#F6F6F6] hover:bg-[#EFEFEF]'
                    }`}
                  >
                    <span className="block text-[14px] font-medium text-pn-ink">{f.label[locale]}</span>
                    <span className="mt-0.5 block text-[13px] text-[#525252]">{f.size[locale]}</span>
                    <span className="mt-1 block text-[13px] leading-[1.45] text-[#737373]">{f.use[locale]}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tr ? 'Başlık' : 'Headline'}>
              <input
                className="bz-input w-full"
                value={kit.headline}
                maxLength={PRINT_KIT_HEADLINE_MAX}
                onChange={(e) => update({ headline: clampText(e.target.value, PRINT_KIT_HEADLINE_MAX) })}
              />
            </Field>
            <Field label={tr ? 'Alt satır' : 'Second line'}>
              <input
                className="bz-input w-full"
                value={kit.subline}
                maxLength={PRINT_KIT_SUBLINE_MAX}
                onChange={(e) => update({ subline: clampText(e.target.value, PRINT_KIT_SUBLINE_MAX) })}
              />
            </Field>
          </div>
          {wordingText && (
            <p className="-mt-2 text-[12.5px] text-[#D92D20]" role="alert">
              {wordingText}
            </p>
          )}

          {hasLabels && (
            <APSwitch
              size="sm"
              checked={kit.showLabel}
              onChange={(v) => update({ showLabel: v })}
              label={tr ? 'Etiketi kartta yaz' : 'Print the label on the card'}
              sublabel={tr ? 'Hangi kartın hangi masaya gideceğini gösterir.' : 'Shows which card belongs to which table.'}
            />
          )}

          {spec.extras ? (
            <div className="space-y-3 rounded-2xl bg-[#F6F6F6] p-4">
              {restaurant.menuAvailable ? (
                <APSwitch
                  size="sm"
                  checked={kit.includeMenu}
                  onChange={(v) => update({ includeMenu: v })}
                  label={tr ? 'Menü QR’ı ekle' : 'Add the menu QR'}
                  sublabel={tr ? 'Yayındaki dijital menünüzü açar.' : 'Opens your published digital menu.'}
                />
              ) : (
                <p className="text-[12.5px] leading-[1.5] text-[#737373]">
                  {tr
                    ? 'Menü QR’ı, dijital menünüz yayındayken eklenebilir.'
                    : 'The menu QR can be added once your digital menu is published.'}
                </p>
              )}
              <APSwitch
                size="sm"
                checked={kit.includeWifi}
                onChange={(v) => update({ includeWifi: v })}
                label={tr ? 'Wi-Fi QR’ı ekle' : 'Add a Wi-Fi QR'}
                sublabel={tr ? 'Müşteri okutunca ağa bağlanır. Puan vermekten bağımsızdır.' : 'Customers scan to join the network. Not tied to rating.'}
              />
              {kit.includeWifi && (
                <div className="grid gap-3 border-t border-pn-line pt-3 sm:grid-cols-2">
                  <Field label={tr ? 'Ağ adı' : 'Network name'}>
                    <input
                      className="bz-input w-full"
                      value={kit.wifi.ssid}
                      maxLength={64}
                      autoComplete="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      onChange={(e) => updateWifi({ ssid: e.target.value })}
                    />
                  </Field>
                  <Field label={tr ? 'Güvenlik' : 'Security'}>
                    <PulseSelect
                      value={kit.wifi.security}
                      onChange={(v) => updateWifi({ security: v as WifiSecurity })}
                      options={[
                        { value: 'WPA', label: 'WPA / WPA2 / WPA3' },
                        { value: 'WEP', label: 'WEP' },
                        { value: 'nopass', label: tr ? 'Şifresiz' : 'Open network' },
                      ]}
                    />
                  </Field>
                  {kit.wifi.security !== 'nopass' && (
                    <Field label={tr ? 'Şifre' : 'Password'}>
                      <input
                        className="bz-input w-full"
                        value={kit.wifi.password}
                        maxLength={64}
                        autoComplete="off"
                        autoCapitalize="off"
                        autoCorrect="off"
                        spellCheck={false}
                        onChange={(e) => updateWifi({ password: e.target.value })}
                      />
                    </Field>
                  )}
                  {kit.wifi.security !== 'nopass' && (
                    <div className="flex items-end pb-1">
                      <APSwitch
                        size="sm"
                        checked={kit.showWifiPassword}
                        onChange={(v) => update({ showWifiPassword: v })}
                        label={tr ? 'Şifreyi kartta yaz' : 'Print the password'}
                      />
                    </div>
                  )}
                  {wifiIssue && (
                    <p className="text-[12.5px] text-[#D92D20] sm:col-span-2" role="alert">
                      {wifiIssueText(wifiIssue, locale)}
                    </p>
                  )}
                  <p className="flex items-start gap-1.5 text-[12px] leading-[1.5] text-[#737373] sm:col-span-2">
                    <Info size={13} className="mt-[2px] shrink-0" aria-hidden="true" />
                    {tr
                      ? 'Wi-Fi bilgisi yalnız bu tarayıcıda saklanır, Buaze’ye gönderilmez.'
                      : 'The Wi-Fi details stay in this browser; they are not sent to Buaze.'}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <p className="rounded-2xl bg-[#F6F6F6] px-4 py-3 text-[12.5px] leading-[1.5] text-[#525252]">
              {tr
                ? 'Bu boyutta yalnız puan QR’ı basılır. Menü ve Wi-Fi için masa üçgeni ya da masa kartını seçin.'
                : 'This size prints the rating QR only. Choose the table tent or the table card for menu and Wi-Fi.'}
            </p>
          )}
        </div>

        <div className="min-w-0">
          <p className="mb-2 text-[14px] font-medium text-pn-ink">{tr ? 'Önizleme' : 'Preview'}</p>
          <div className="flex min-h-[260px] items-center justify-center rounded-[24px] bg-[#F6F6F6] p-4">
            {data ? (
              <div
                style={{ width: previewW, height: previewH }}
                className="overflow-hidden rounded-md shadow-[0_1px_3px_rgba(0,0,0,0.12)]"
              >
                <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left' }}>
                  <KitCard format={kit.format} data={data} />
                </div>
              </div>
            ) : libError ? (
              <p className="text-[13px] text-[#D92D20]">{tr ? 'Önizleme hazırlanamadı.' : 'The preview could not be prepared.'}</p>
            ) : codes ? (
              <p className="text-[14px] text-[#737373]">{tr ? 'Basılacak kodları seçin.' : 'Choose the codes to print.'}</p>
            ) : (
              <Loader2 size={20} className="animate-spin text-[#9A9A9A]" aria-label={tr ? 'Hazırlanıyor' : 'Preparing'} />
            )}
          </div>
          <p className="mt-2 text-[13px] leading-[1.5] text-[#737373]">
            {sheetLine(kit.format, picked.length, sheetCount, tr)}
            <span className="sm:hidden">
              {tr
                ? ' Yazdırırken kâğıt A4, ölçek %100 olsun; “PDF olarak kaydet” ile dosya da alabilirsiniz.'
                : ' Print on A4 at 100 % scale; “Save as PDF” gives you a file.'}
            </span>
          </p>
        </div>
      </div>

      {printHost && cards && cards.length > 0 && createPortal(<KitPrintout format={kit.format} cards={cards} />, printHost)}
    </Modal>
  );
}

export default PrintKitDialog;
