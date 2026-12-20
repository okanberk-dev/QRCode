'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info, Loader2, Printer } from 'lucide-react';
import { APSwitch, Field, Modal, PulseSelect } from '@/components/ui';
import { ensureScannableDark, normaliseHex } from '@/lib/qr-colors';
import { SITE_URL } from '@/lib/site';
import {
  PRINT_KIT_FORMATS,
  PRINT_KIT_FORMAT_ORDER,
  PRINT_KIT_HEADLINE_MAX,
  PRINT_KIT_SUBLINE_MAX,
  clampText,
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
import { KitCard, KitSheet, type KitCardData, type KitQr } from './PrintKitSheets';

export interface PrintKitTarget {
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
  target: PrintKitTarget;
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

function loadSaved(restaurantId: string, locale: 'tr' | 'en'): PrintKitSaved {
  try {
    return readPrintKit(window.localStorage.getItem(printKitStorageKey(restaurantId)), locale);
  } catch {
    return readPrintKit(null, locale);
  }
}

/**
 * "Masa kartı ve çıkartma": prints the owner's QR on a table tent, A6 table
 * cards, stickers or check-presenter cards, optionally with a menu QR and a
 * Wi-Fi QR next to it. Everything is drawn in the browser (vector QR, the
 * panel font) and printed with the browser's dialog, which can also save a
 * PDF. Settings, the Wi-Fi password included, stay in this browser only.
 */
export function PrintKitDialog({ target, restaurant, locale, onClose, onPrinted }: PrintKitDialogProps) {
  const tr = locale === 'tr';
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
  const light = normaliseHex(target.lightColor ?? '') ?? '#FFFFFF';
  const dark = ensureScannableDark(target.darkColor ?? INK, light).color;
  const accent = normaliseHex(restaurant.primaryColor ?? '') ?? INK;
  const menuUrl = restaurant.menuAvailable ? `${SITE_URL}/menu/${restaurant.slug}?source=qr` : null;
  const wifiIssue = kit.includeWifi && spec.extras ? validateWifi(kit.wifi) : null;
  const wordingIssue = printKitWordingIssue(`${kit.headline} ${kit.subline}`);

  const data: KitCardData | null = useMemo(() => {
    if (!qrLib) return null;
    const make = (text: string): KitQr | null => {
      try {
        const { d, size } = qrMatrixPath(qrLib.create(text, { errorCorrectionLevel: 'M' }).modules);
        return { d, size, dark, light };
      } catch {
        return null;
      }
    };
    const rating = make(target.qrUrl);
    if (!rating) return null;
    const menu = spec.extras && kit.includeMenu && menuUrl ? make(menuUrl) : null;
    const wifiQr =
      spec.extras && kit.includeWifi && !validateWifi(kit.wifi) ? make(wifiQrPayload({ ...kit.wifi, ssid: kit.wifi.ssid.trim() })) : null;
    return {
      locale,
      businessName: restaurant.name,
      headline: kit.headline.trim() || (tr ? 'Deneyiminizi puanlayın' : 'Rate your visit'),
      subline: kit.subline.trim(),
      accent,
      rating,
      menu,
      wifi: wifiQr
        ? {
            qr: wifiQr,
            ssid: kit.wifi.ssid.trim(),
            password: kit.showWifiPassword && kit.wifi.security !== 'nopass' ? kit.wifi.password : null,
          }
        : null,
    };
  }, [qrLib, target.qrUrl, dark, light, spec.extras, kit, menuUrl, locale, restaurant.name, accent, tr]);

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
      title={tr ? 'Masa kartı ve çıkartma' : 'Table cards and stickers'}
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
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-pn-ink">{tr ? 'Ne basılacak?' : 'What to print'}</legend>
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
                    className={`rounded-2xl p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent ${
                      selected ? 'bg-pn-accent-soft ring-2 ring-pn-accent' : 'bg-pn-canvas hover:bg-[#EFEFEF]'
                    }`}
                  >
                    <span className="block text-[14px] font-medium text-pn-ink">{f.label[locale]}</span>
                    <span className="mt-0.5 block text-[12px] text-[#525252]">{f.size[locale]}</span>
                    <span className="mt-1 block text-[12px] leading-[1.45] text-[#737373]">{f.use[locale]}</span>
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

          {spec.extras ? (
            <div className="space-y-3 rounded-2xl bg-pn-canvas p-4">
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
            <p className="rounded-2xl bg-pn-canvas px-4 py-3 text-[12.5px] leading-[1.5] text-[#525252]">
              {tr
                ? 'Bu boyutta yalnız puan QR’ı basılır. Menü ve Wi-Fi için masa üçgeni ya da masa kartını seçin.'
                : 'This size prints the rating QR only. Choose the table tent or the table card for menu and Wi-Fi.'}
            </p>
          )}
        </div>

        <div className="min-w-0">
          <p className="mb-2 text-[13px] font-medium text-pn-ink">{tr ? 'Önizleme' : 'Preview'}</p>
          <div className="flex min-h-[260px] items-center justify-center rounded-[24px] bg-pn-canvas p-4">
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
            ) : (
              <Loader2 size={20} className="animate-spin text-[#9A9A9A]" aria-label={tr ? 'Hazırlanıyor' : 'Preparing'} />
            )}
          </div>
          <p className="mt-2 text-[12px] leading-[1.5] text-[#737373]">
            {kit.format === 'table_tent'
              ? tr
                ? 'A4 kâğıdın iki yarısına aynı yüz basılır; ortadan katlayıp masaya koyun.'
                : 'Both halves of the A4 sheet get the same face; fold it in the middle.'
              : tr
                ? `Bir A4 sayfada ${spec.perSheet} adet, kesim çizgileriyle.`
                : `${spec.perSheet} per A4 sheet, with cut lines.`}
            <span className="sm:hidden">
              {tr
                ? ' Yazdırırken kâğıt A4, ölçek %100 olsun; “PDF olarak kaydet” ile dosya da alabilirsiniz.'
                : ' Print on A4 at 100 % scale; “Save as PDF” gives you a file.'}
            </span>
          </p>
        </div>
      </div>

      {printHost && data && createPortal(<KitSheet format={kit.format} data={data} />, printHost)}
    </Modal>
  );
}

export default PrintKitDialog;
