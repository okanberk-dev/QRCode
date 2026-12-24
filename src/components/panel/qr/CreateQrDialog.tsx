'use client';

import { useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { Check, FileImage, Loader2, Pipette, Printer } from 'lucide-react';
import { Field, Modal, PulseSelect, Tabs } from '@/components/ui';
import type { QrBusiness } from '@/lib/qr-business';
import {
  DEFAULT_QR_PRESET_ID,
  QR_PRESETS,
  contrastRatio,
  ensureScannableDark,
  normaliseHex,
  scoreContrast,
} from '@/lib/qr-colors';
import {
  QR_LABEL_MAX,
  cleanQrLabelInput,
  normalizeQrLabelText,
  qrBatchIssue,
  qrBatchIssueText,
  qrBatchLabels,
  qrLabelKey,
} from '@/lib/qr-labels';
import { reviewQrUrl } from '@/lib/qr-link';
import { resolveBestRedirectPlatform, usableReviewProviders } from '@/lib/platform-redirect-resolver';
import { SITE_URL } from '@/lib/site';
import { QrGlyph } from './QrGlyph';
import { QR_PLATFORM_LABELS, downloadQrPng, qrCodeName, qrDownloadErrorMessage } from './qr-shared';

/** A code as POST /api/restaurants/[id]/qr/history returns it. */
export interface SavedQr {
  id: string;
  restaurantId: string;
  qrUrl: string;
  tableNumber: string | null;
  platform: string | null;
  serviceType?: string | null;
  type?: string | null;
  darkColor: string | null;
  lightColor: string | null;
  createdAt: string;
}

type Mode = 'single' | 'batch';
type ColourId = string; // a preset id, 'brand' or 'custom'

interface CreateQrDialogProps {
  restaurants: QrBusiness[];
  defaultRestaurantId?: string;
  locale: 'tr' | 'en';
  /** Codes already in the list: a table that has one is not made twice. */
  existing: Array<{ restaurantId: string; tableNumber: string | null; platform: string | null }>;
  /** Where the review links of a business are added. */
  platformsHref: (restaurantId: string) => string;
  onClose: () => void;
  onSaved: (restaurantId: string, rows: SavedQr[]) => void;
  /** Opens the print kit with the new codes; left out where there is no kit. */
  onPrint?: (restaurantId: string, rows: SavedQr[]) => void;
}

/** Codes drawn in the batch preview before "+12". */
const PREVIEW_CELLS = 8;

/**
 * "QR oluştur": one screen with the code drawn as you choose. Either one
 * code, or a row of table codes in one go; the owner prints them right after.
 */
export function CreateQrDialog({
  restaurants,
  defaultRestaurantId,
  locale,
  existing,
  platformsHref,
  onClose,
  onSaved,
  onPrint,
}: CreateQrDialogProps) {
  const tr = locale === 'tr';
  const formId = useId();
  const [restaurantId, setRestaurantId] = useState(defaultRestaurantId ?? restaurants[0]?.id ?? '');
  const [mode, setMode] = useState<Mode>('single');
  const [label, setLabel] = useState('');
  const [prefix, setPrefix] = useState(tr ? 'Masa' : 'Table');
  const [from, setFrom] = useState('1');
  const [to, setTo] = useState('10');
  const [platform, setPlatform] = useState('');
  const [colour, setColour] = useState<{ id: ColourId; dark: string; light: string }>(() => {
    const p = QR_PRESETS.find((x) => x.id === DEFAULT_QR_PRESET_ID) ?? QR_PRESETS[0];
    return { id: p.id, dark: p.dark, light: p.light };
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ rows: SavedQr[]; created: number } | null>(null);
  const [downloading, setDownloading] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const business = restaurants.find((r) => r.id === restaurantId) ?? restaurants[0] ?? null;

  // Review pages this business has open; the first entry is what a code
  // without a choice opens today.
  const providers = useMemo(() => (business ? usableReviewProviders(business) : []), [business]);
  const fallback = useMemo(
    () => (business ? resolveBestRedirectPlatform({ restaurant: business }).provider : null),
    [business],
  );
  const pinned = platform && (providers as string[]).includes(platform) ? platform : null;
  const opens = pinned ?? fallback;

  // Labels
  const plan = { prefix, from: Number(from), to: Number(to) };
  const planIssue = mode === 'batch' ? qrBatchIssue(plan) : null;
  const labels: Array<string | null> = mode === 'batch' ? qrBatchLabels(plan) : [normalizeQrLabelText(label)];
  const have = useMemo(
    () =>
      new Set(
        existing
          .filter((e) => e.restaurantId === restaurantId && (e.platform ?? null) === pinned)
          .map((e) => qrLabelKey(e.tableNumber)),
      ),
    [existing, restaurantId, pinned],
  );
  const generalExists = have.has(qrLabelKey(null));
  const already = labels.filter((l) => have.has(qrLabelKey(l))).length;

  // Colours
  const dark = normaliseHex(colour.dark);
  const light = normaliseHex(colour.light);
  const contrast = dark && light ? scoreContrast(dark, light) : null;
  const colourIssue =
    colour.id !== 'custom'
      ? null
      : !contrast
        ? tr
          ? 'Renk kodunu #1A2B3C biçiminde yazın.'
          : 'Write the colour as #1A2B3C.'
        : contrast.level === 'risky'
          ? tr
            ? 'Bu iki renk birbirine çok yakın, telefonlar kodu okuyamaz.'
            : 'These two colours are too close; phones cannot read the code.'
          : null;
  const colourHint =
    colour.id === 'custom' && contrast?.level === 'passable'
      ? tr
        ? 'Loş ışıkta zor okunabilir; biraz daha koyu bir renk daha rahat çalışır.'
        : 'It may be hard to scan in dim light; a slightly darker colour works better.'
      : null;
  const brand = useMemo(() => {
    const hex = normaliseHex(business?.primaryColor ?? '');
    // The database default is not a colour the owner chose, and a near-black
    // brand is the first swatch already.
    if (!hex || hex === '#1A73E8' || contrastRatio(hex, '#FFFFFF') > 17) return null;
    return ensureScannableDark(hex, '#FFFFFF').color;
  }, [business?.primaryColor]);

  const count = labels.length;
  const allExist = mode === 'batch' && count > 0 && already === count;
  const blocked = !business || count === 0 || planIssue !== null || colourIssue !== null || allExist;

  const changeBusiness = (id: string) => {
    setRestaurantId(id);
    setPlatform('');
    if (colour.id === 'brand') setColour({ id: 'classic', dark: '#000000', light: '#FFFFFF' });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || !business) return;
    if (blocked) {
      // The reason already stands under the field; bring the owner to it.
      const at = colourIssue && !planIssue ? '[data-qr-colour]' : '[data-qr-label]';
      formRef.current?.querySelector<HTMLInputElement>(at)?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    const plain = dark === '#000000' && light === '#FFFFFF';
    try {
      const res = await fetch(`/api/restaurants/${business.id}/qr/history`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ labels, platform: pinned, dark: plain ? null : dark, light: plain ? null : light }),
      });
      const body = (await res.json().catch(() => null)) as { rows?: SavedQr[]; created?: number; code?: string } | null;
      if (!res.ok || !body?.rows?.length) {
        setError(saveErrorText(body?.code ?? null, res.status, tr));
        return;
      }
      setSaved({ rows: body.rows, created: body.created ?? 0 });
      onSaved(business.id, body.rows);
    } catch {
      setError(tr ? 'Bağlantı kurulamadı. İnternetinizi kontrol edip yeniden deneyin.' : 'No connection. Check your internet and try again.');
    } finally {
      setSaving(false);
    }
  };

  const downloadPng = async (row: SavedQr) => {
    setDownloading(true);
    setError(null);
    try {
      await downloadQrPng(row, `${business?.name ?? ''} - ${qrCodeName(row, locale)}`);
    } catch (err) {
      setError(qrDownloadErrorMessage(err, tr));
    } finally {
      setDownloading(false);
    }
  };

  const startOver = () => {
    setSaved(null);
    setError(null);
    setLabel('');
    setMode('single');
  };

  const names = (saved?.rows.map((r) => r.tableNumber) ?? labels).map((tableNumber) =>
    qrCodeName({ tableNumber, platform: null }, locale),
  );
  const preview = (
    <Preview
      names={names}
      urls={(saved?.rows.map((r) => r.tableNumber) ?? labels).map((table) =>
        reviewQrUrl(SITE_URL, business?.slug ?? '', { table, platform: pinned }),
      )}
      dark={dark ?? '#000000'}
      light={light ?? '#FFFFFF'}
      businessName={business?.name ?? ''}
      caption={
        opens
          ? tr
            ? `Okutan müşteri puan verir. Yüksek puanda ${QR_PLATFORM_LABELS[opens]} yorum sayfası açılır.`
            : `Customers who scan it give a rating. A high rating opens the ${QR_PLATFORM_LABELS[opens]} review page.`
          : tr
            ? 'Okutan müşteri puan verir. Yüksek puanda açılacak bir yorum sayfası henüz bağlı değil.'
            : 'Customers who scan it give a rating. No review page is connected for high ratings yet.'
      }
      tr={tr}
    />
  );

  if (saved) {
    const many = saved.rows.length > 1;
    const kept = saved.rows.length - saved.created;
    return (
      <Modal
        title={many ? (tr ? `${saved.rows.length} kod hazır` : `${saved.rows.length} codes are ready`) : tr ? 'QR kodunuz hazır' : 'Your QR code is ready'}
        onClose={onClose}
        size={840}
        footer={
          <div className="flex w-full flex-wrap justify-end gap-2">
            <button type="button" onClick={startOver} className="bz-btn mr-auto max-sm:w-full">
              {tr ? 'Bir kod daha oluştur' : 'Create another code'}
            </button>
            {!many && (
              <button type="button" onClick={() => void downloadPng(saved.rows[0])} disabled={downloading} className="bz-btn max-sm:flex-1">
                {downloading ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <FileImage size={15} aria-hidden="true" />}
                {tr ? 'PNG indir' : 'Download PNG'}
              </button>
            )}
            {onPrint ? (
              <button type="button" onClick={() => onPrint(restaurantId, saved.rows)} className="bz-btn-primary max-sm:flex-1">
                <Printer size={16} aria-hidden="true" />
                {many ? (tr ? 'Hepsini yazdır' : 'Print all') : tr ? 'Yazdır' : 'Print'}
              </button>
            ) : (
              <button type="button" onClick={onClose} className="bz-btn-primary max-sm:flex-1">
                {tr ? 'Bitir' : 'Done'}
              </button>
            )}
          </div>
        }
      >
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 self-center" role="status">
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-pn-olive text-pn-ink" aria-hidden="true">
              <Check size={26} strokeWidth={2.2} />
            </span>
            <p className="mt-5 text-[24px] font-medium leading-[1.2] text-pn-ink">
              {many ? rangeText(names) : names[0]}
            </p>
            <p className="mt-2 max-w-[42ch] text-[15px] leading-[1.6] text-pn-muted">
              {many && kept > 0
                ? tr
                  ? `${saved.created} yeni kod oluşturuldu; ${kept} tanesi zaten listenizdeydi. `
                  : `${saved.created} new codes were made; ${kept} were already in your list. `
                : null}
              {onPrint
                ? tr
                  ? 'Masa kartı ya da çıkartma olarak yazdırıp yerine koyun. Daha sonra QR kodları sayfasından da yazdırabilirsiniz.'
                  : 'Print table cards or stickers and put them out. You can also print them later from the QR codes page.'
                : tr
                  ? 'Kod işletmenin QR listesine eklendi.'
                  : "The code was added to the business's QR list."}
            </p>
            {error && (
              <p role="alert" className="mt-3 text-[14px] text-pn-negative">
                {error}
              </p>
            )}
          </div>
          {preview}
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title={tr ? 'QR oluştur' : 'Create QR code'}
      onClose={onClose}
      size={840}
      footer={
        <div className="flex w-full gap-2 sm:justify-end">
          <button type="button" onClick={onClose} className="bz-btn max-sm:flex-1">
            {tr ? 'Vazgeç' : 'Cancel'}
          </button>
          <button type="submit" form={formId} disabled={saving} aria-busy={saving || undefined} className="bz-btn-primary max-sm:flex-1 disabled:opacity-60">
            {mode === 'batch' && count > 0
              ? tr
                ? `${count} kod oluştur`
                : `Create ${count} codes`
              : tr
                ? 'QR oluştur'
                : 'Create code'}
          </button>
        </div>
      }
    >
      <div className="grid gap-x-7 gap-y-6 md:grid-cols-[minmax(0,1fr)_300px]">
        <form id={formId} ref={formRef} onSubmit={submit} className="min-w-0 space-y-6">
          <Tabs
            items={[
              { id: 'single', label: tr ? 'Tek kod' : 'One code' },
              { id: 'batch', label: tr ? 'Masalar için toplu' : 'A row of tables' },
            ]}
            active={mode}
            onChange={(id) => setMode(id as Mode)}
            ariaLabel={tr ? 'Kaç kod oluşturulacak' : 'How many codes'}
          />

          {restaurants.length > 1 && (
            <Field label={tr ? 'İşletme' : 'Business'}>
              <PulseSelect
                className="w-full"
                value={restaurantId}
                onChange={changeBusiness}
                options={restaurants.map((r) => ({ value: r.id, label: r.name }))}
              />
            </Field>
          )}

          {mode === 'single' ? (
            <Field
              label={tr ? 'Etiket' : 'Label'}
              hint={
                tr
                  ? `Kodun duracağı yer: Masa 4, Kasa, Teras 2. ${generalExists ? 'Boş bırakırsanız genel kodunuzun rengi değişir.' : 'Boş bırakırsanız işletmenin genel kodu olur.'}`
                  : `Where the code goes: Table 4, Counter, Terrace 2. ${generalExists ? 'Left empty, it changes the colour of your general code.' : 'Left empty, it is the general code of the business.'}`
              }
            >
              <input
                data-qr-label=""
                className="bz-input w-full"
                value={label}
                onChange={(e) => setLabel(cleanQrLabelInput(e.target.value))}
                placeholder={tr ? 'Masa 4' : 'Table 4'}
                maxLength={QR_LABEL_MAX}
                autoComplete="off"
                autoFocus={typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches}
              />
            </Field>
          ) : (
            <fieldset>
              <legend className="mb-2 text-[14px] font-medium text-pn-ink">{tr ? 'Hangi masalar?' : 'Which tables?'}</legend>
              <p className="mb-3 text-[13px] leading-[1.45] text-pn-muted">
                {tr
                  ? 'Her masanın kendi kodu olur; hangi masadan kaç puan geldiğini görürsünüz.'
                  : 'Every table gets its own code, so you see how many ratings each table brings.'}
              </p>
              <div className="grid grid-cols-[minmax(0,1fr)_84px_84px] gap-2.5 max-[360px]:grid-cols-2 max-[360px]:[&>:first-child]:col-span-2 sm:grid-cols-[minmax(0,1fr)_104px_104px]">
                <SmallField label={tr ? 'Ad' : 'Name'}>
                  <input
                    className="bz-input w-full"
                    value={prefix}
                    onChange={(e) => setPrefix(cleanQrLabelInput(e.target.value))}
                    maxLength={QR_LABEL_MAX - 2}
                    placeholder={tr ? 'Masa' : 'Table'}
                    autoComplete="off"
                  />
                </SmallField>
                <SmallField label={tr ? 'İlk' : 'First'}>
                  <input
                    className="bz-input w-full tabular-nums"
                    value={from}
                    onChange={(e) => setFrom(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    inputMode="numeric"
                    autoComplete="off"
                  />
                </SmallField>
                <SmallField label={tr ? 'Son' : 'Last'}>
                  <input
                    data-qr-label=""
                    className="bz-input w-full tabular-nums"
                    value={to}
                    onChange={(e) => setTo(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    inputMode="numeric"
                    autoComplete="off"
                  />
                </SmallField>
              </div>
            </fieldset>
          )}

          <Note tone={planIssue ? 'warn' : 'quiet'}>
            {planIssue
              ? qrBatchIssueText(planIssue, locale)
              : allExist
                ? tr
                  ? 'Bu kodların hepsi zaten listenizde.'
                  : 'All of these codes are already in your list.'
                : mode === 'batch' && already > 0
                  ? tr
                    ? `${already} tanesi zaten listenizde; onlar olduğu gibi kalır.`
                    : `${already} of them are already in your list and stay as they are.`
                  : mode === 'single' && already > 0 && labels[0] !== null
                    ? tr
                      ? 'Bu etiketle bir kodunuz var. Yeniden oluşturmak yalnız rengini değiştirir, basılı olan çalışmaya devam eder.'
                      : 'You already have a code with this label. Creating it again only changes its colour; the printed one keeps working.'
                    : null}
          </Note>

          {providers.length > 1 && (
            <Field label={tr ? 'Yüksek puanda açılacak yorum sayfası' : 'Review page a high rating opens'}>
              <PulseSelect
                className="w-full"
                value={pinned ?? ''}
                onChange={setPlatform}
                options={[
                  {
                    value: '',
                    label: fallback
                      ? tr
                        ? `İşletmenin varsayılanı (${QR_PLATFORM_LABELS[fallback]})`
                        : `Business default (${QR_PLATFORM_LABELS[fallback]})`
                      : tr
                        ? 'İşletmenin varsayılanı'
                        : 'Business default',
                  },
                  ...providers.map((p) => ({ value: p, label: QR_PLATFORM_LABELS[p] })),
                ]}
              />
            </Field>
          )}
          {business && providers.length === 0 && (
            <Note tone="warn">
              {tr ? 'Yüksek puan veren müşteriye açılacak yorum sayfanız yok. ' : 'There is no review page to open after a high rating. '}
              <Link href={platformsHref(business.id)} className="font-medium text-pn-ink underline underline-offset-2">
                {tr ? 'Google bağlantısını ekle' : 'Add your Google link'}
              </Link>
            </Note>
          )}

          <fieldset>
            <legend className="mb-2.5 text-[14px] font-medium text-pn-ink">{tr ? 'Renk' : 'Colour'}</legend>
            <div className="flex flex-wrap gap-2">
              {QR_PRESETS.map((p) => (
                <Swatch
                  key={p.id}
                  name={tr ? p.labelTr : p.labelEn}
                  dark={p.dark}
                  light={p.light}
                  selected={colour.id === p.id}
                  onSelect={() => setColour({ id: p.id, dark: p.dark, light: p.light })}
                />
              ))}
              {brand && (
                <Swatch
                  name={tr ? 'İşletme renginiz' : 'Your brand colour'}
                  dark={brand}
                  light="#FFFFFF"
                  selected={colour.id === 'brand'}
                  onSelect={() => setColour({ id: 'brand', dark: brand, light: '#FFFFFF' })}
                />
              )}
              <button
                type="button"
                aria-pressed={colour.id === 'custom'}
                onClick={() => setColour((c) => ({ ...c, id: 'custom' }))}
                className={`inline-flex h-11 items-center gap-2 rounded-full px-4 text-[13px] font-medium text-pn-ink transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-2 ${
                  colour.id === 'custom' ? 'bg-pn-accent-soft ring-2 ring-pn-accent' : 'bg-pn-canvas hover:bg-[#EDEDED]'
                }`}
              >
                <Pipette size={15} aria-hidden="true" />
                {tr ? 'Başka renk' : 'Another colour'}
              </button>
            </div>
            {colour.id === 'custom' && (
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <ColourInput
                  label={tr ? 'Kod' : 'Code'}
                  value={colour.dark}
                  onChange={(v) => setColour((c) => ({ ...c, dark: v }))}
                />
                <ColourInput
                  label={tr ? 'Zemin' : 'Background'}
                  value={colour.light}
                  onChange={(v) => setColour((c) => ({ ...c, light: v }))}
                />
              </div>
            )}
            <div className="mt-2.5 empty:hidden">
              <Note tone="warn">{colourIssue ?? colourHint}</Note>
            </div>
          </fieldset>

          {error && (
            <p role="alert" className="text-[14px] leading-[1.5] text-pn-negative">
              {error}
            </p>
          )}
        </form>
        {preview}
      </div>
    </Modal>
  );
}

/** The code as it will be printed; a row of tables shows its first codes. */
function Preview({
  names,
  urls,
  dark,
  light,
  businessName,
  caption,
  tr,
}: {
  names: string[];
  urls: string[];
  dark: string;
  light: string;
  businessName: string;
  caption: string;
  tr: boolean;
}) {
  const many = names.length > 1;
  const cells = names.length > PREVIEW_CELLS + 1 ? PREVIEW_CELLS : names.length;
  const rest = names.length - cells;
  return (
    <div className="min-w-0 self-start rounded-[24px] bg-pn-canvas p-4" aria-live="polite">
      {many ? (
        <div className="grid grid-cols-3 gap-2">
          {names.slice(0, cells).map((name, i) => (
            <div key={name} className="min-w-0 rounded-[14px] bg-white p-2 text-center">
              <QrGlyph exact url={urls[i]} dark={dark} light={light} className="w-full rounded-[6px]" />
              <span className="mt-1.5 block truncate text-[12px] font-medium text-pn-ink">{name}</span>
            </div>
          ))}
          {rest > 0 && (
            <div className="flex items-center justify-center rounded-[14px] bg-white p-2 text-center text-[13px] text-pn-muted">
              {tr ? `${rest} kod daha` : `${rest} more`}
            </div>
          )}
        </div>
      ) : (
        <div className="mx-auto w-full max-w-[232px] rounded-[20px] bg-white p-4 text-center">
          <QrGlyph
            exact
            url={urls[0] ?? SITE_URL}
            dark={dark}
            light={light}
            label={tr ? `${names[0] ?? ''} QR kodu` : `${names[0] ?? ''} QR code`}
            className="w-full rounded-[10px]"
          />
          <p className="mt-3 truncate text-[16px] font-medium text-pn-ink">{names[0]}</p>
          <p className="truncate text-[13px] text-pn-muted">{businessName}</p>
        </div>
      )}
      <p className="mt-4 text-[13px] leading-[1.5] text-pn-muted">{caption}</p>
    </div>
  );
}

function SmallField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[13px] text-pn-muted">{label}</span>
      {children}
    </label>
  );
}

/** One line under a field; renders nothing when there is nothing to say. */
function Note({ tone, children }: { tone: 'quiet' | 'warn'; children: ReactNode }) {
  if (!children) return null;
  return (
    <p className={`text-[13px] leading-[1.5] ${tone === 'warn' ? 'text-pn-warn' : 'text-pn-muted'}`} role={tone === 'warn' ? 'alert' : undefined}>
      {children}
    </p>
  );
}

function Swatch({
  name,
  dark,
  light,
  selected,
  onSelect,
}: {
  name: string;
  dark: string;
  light: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={name}
      title={name}
      onClick={onSelect}
      className={`inline-flex h-11 w-11 items-center justify-center rounded-full border border-pn-line transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-2 ${
        selected ? 'ring-2 ring-pn-accent ring-offset-2' : ''
      }`}
      style={{ background: light }}
    >
      <span className="block h-5 w-5 rounded-[6px]" style={{ background: dark }} aria-hidden="true" />
    </button>
  );
}

function ColourInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="min-w-0">
      <span className="mb-1.5 block text-[13px] text-pn-muted">{label}</span>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={normaliseHex(value) ?? '#000000'}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          aria-label={label}
          className="h-11 w-11 shrink-0 cursor-pointer overflow-hidden rounded-full border border-pn-line bg-white p-0 [&::-moz-color-swatch]:rounded-full [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:rounded-full [&::-webkit-color-swatch]:border-0"
        />
        <input
          data-qr-colour=""
          value={value}
          onChange={(e) => onChange(e.target.value.trim().slice(0, 7))}
          aria-label={`${label}, hex`}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          className="bz-input min-w-0 flex-1 tabular-nums"
        />
      </div>
    </div>
  );
}

/** "Masa 1 – Masa 20" for the row that was just made. */
function rangeText(names: string[]): string {
  return names.length > 1 ? `${names[0]} – ${names[names.length - 1]}` : names[0] ?? '';
}

function saveErrorText(code: string | null, status: number, tr: boolean): string {
  switch (code) {
    case 'UNAUTHORIZED':
      return tr ? 'Oturumunuz sona erdi. Yeniden giriş yapın.' : 'Your session ended. Please sign in again.';
    case 'FORBIDDEN':
      return tr ? 'Bu işletmede yalnız görüntüleme yetkiniz var; kodu işletme sahibi oluşturabilir.' : 'You can only view this business; its owner can create the code.';
    case 'RATE_LIMITED':
      return tr ? 'Çok fazla istek oldu. Bir dakika sonra yeniden deneyin.' : 'Too many requests. Try again in a minute.';
    case 'INVALID_LABEL':
      return tr
        ? `Etikette harf, rakam, boşluk, tire ve alt çizgi kullanın (en çok ${QR_LABEL_MAX} karakter).`
        : `Use letters, numbers, spaces, hyphens and underscores in the label (${QR_LABEL_MAX} characters at most).`;
    case 'LOW_CONTRAST':
      return tr ? 'Bu iki renk birbirine çok yakın, telefonlar kodu okuyamaz.' : 'These two colours are too close; phones cannot read the code.';
    case 'BUSINESS_PAUSED':
      return tr ? 'Bu işletme duraklatılmış. Yeni QR için önce etkinleştirin.' : 'This business is paused. Reactivate it to create a new code.';
    case 'PLATFORM_LOCKED':
      return tr ? 'Google dışındaki yorum sayfaları bu işletmede kapalı.' : 'Review pages other than Google are turned off for this business.';
    default:
      return status === 401
        ? tr
          ? 'Oturumunuz sona erdi. Yeniden giriş yapın.'
          : 'Your session ended. Please sign in again.'
        : tr
          ? 'QR kodu kaydedilemedi. Biraz sonra yeniden deneyin.'
          : 'The QR code could not be saved. Try again shortly.';
  }
}

export default CreateQrDialog;
