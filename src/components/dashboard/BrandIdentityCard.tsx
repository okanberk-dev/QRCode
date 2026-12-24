'use client';

import { useEffect, useRef, useState } from 'react';
import { ColorPicker, Field, PulseSelect } from '@/components/ui';
import { SettingsCard } from '@/components/dashboard/settings/SettingsCard';
import { UnsavedChangesBar } from '@/components/dashboard/settings/UnsavedChangesBar';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import { contrast } from '@/lib/menu-palette';
import { compressImage } from '@/lib/client-image';
import { initialOf } from '@/lib/initial';

interface BrandIdentityCardProps {
  restaurantId: string;
  /** Current restaurant name (used in preview header). */
  restaurantName: string;
  isTr: boolean;
}

interface BrandFormState {
  logoUrl: string | null;
  faviconUrl: string | null;
  primaryColor: string;
  secondaryColor: string | null;
  accentColor: string;
  accentFont: string;
  slogan: string;
}

const DEFAULT_FORM: BrandFormState = {
  logoUrl: null,
  faviconUrl: null,
  primaryColor: '#0A0A0A',
  secondaryColor: null,
  accentColor: '#C6F24E',
  accentFont: 'Space Grotesk',
  slogan: '',
};

const FONT_OPTIONS = ['Space Grotesk', 'Inter', 'Manrope', 'system'];
const SLOGAN_MAX = 140;

const FONT_FAMILY_MAP: Record<string, string> = {
  // The business's public-page font, not the panel's (§49): resolve the
  // family directly instead of --font-heading (Geist inside the panel).
  'Space Grotesk': 'var(--font-space-grotesk), sans-serif',
  Inter: 'var(--font-inter), sans-serif',
  Manrope: 'Manrope, var(--font-space-grotesk), sans-serif',
  system: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
};

/** Codes like `save_failed` never reach the owner. */
function readable(raw: string, fallback: string): string {
  return !raw || /^[a-z0-9_]+$/i.test(raw) ? fallback : raw;
}

/**
 * Logo, tab icon, slogan, colours and font of the business, with a small
 * preview. Images go through `compressImage` → POST
 * `/api/restaurants/[id]/menu/upload`; everything is saved together with the
 * save bar (PUT `/api/settings/brand`).
 */
export default function BrandIdentityCard({
  restaurantId,
  restaurantName,
  isTr,
}: BrandIdentityCardProps) {
  const logoInputRef = useRef<HTMLInputElement>(null);
  const faviconInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingFavicon, setUploadingFavicon] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [form, setForm] = useState<BrandFormState>(DEFAULT_FORM);
  const [initial, setInitial] = useState<BrandFormState>(DEFAULT_FORM);

  // Load current brand settings
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/settings/brand?restaurantId=${restaurantId}`);
        if (!res.ok) throw new Error('load_failed');
        const data = await res.json();
        if (cancelled) return;
        const next: BrandFormState = {
          logoUrl: data.logoUrl ?? null,
          faviconUrl: data.faviconUrl ?? null,
          primaryColor: data.primaryColor ?? '#0A0A0A',
          secondaryColor: data.secondaryColor ?? null,
          accentColor: data.accentColor ?? '#C6F24E',
          accentFont: data.accentFont ?? 'Space Grotesk',
          slogan: data.slogan ?? '',
        };
        setForm(next);
        setInitial(next);
      } catch {
        if (!cancelled) {
          setError(isTr ? 'Marka ayarları yüklenemedi.' : 'Could not load brand settings.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [restaurantId, isTr]);

  const isDirty = JSON.stringify(form) !== JSON.stringify(initial);

  const handleUpload = async (kind: 'logo' | 'favicon', file: File) => {
    if (!file.type.startsWith('image/')) {
      setError(isTr ? 'Yalnız görsel dosyası yükleyebilirsiniz.' : 'Only image files are allowed.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError(isTr ? 'Görsel 5 MB\'dan büyük olamaz.' : 'Image must be smaller than 5 MB.');
      return;
    }
    setError(null);
    setSuccess(null);
    if (kind === 'logo') setUploadingLogo(true);
    else setUploadingFavicon(true);
    try {
      const compressed = await compressImage(file, {
        maxDim: kind === 'favicon' ? 256 : 1024,
        quality: 0.85,
      });
      const fd = new FormData();
      fd.append('file', compressed);
      fd.append('kind', kind);
      const res = await fetch(`/api/restaurants/${restaurantId}/menu/upload`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'upload_failed');
      setForm((prev) =>
        kind === 'logo' ? { ...prev, logoUrl: data.url } : { ...prev, faviconUrl: data.url },
      );
    } catch (e) {
      setError(readable((e as Error).message, isTr ? 'Görsel yüklenemedi. Yeniden deneyin.' : 'The image could not be uploaded. Try again.'));
    } finally {
      if (kind === 'logo') setUploadingLogo(false);
      else setUploadingFavicon(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const sloganTrim = form.slogan.trim();
      if (sloganTrim.length > SLOGAN_MAX) {
        throw new Error(isTr ? 'Slogan çok uzun.' : 'Slogan is too long.');
      }
      const res = await fetch('/api/settings/brand', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantId,
          logoUrl: form.logoUrl,
          faviconUrl: form.faviconUrl,
          primaryColor: form.primaryColor,
          secondaryColor: form.secondaryColor,
          accentColor: form.accentColor,
          accentFont: form.accentFont,
          slogan: sloganTrim || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'save_failed');
      const saved: BrandFormState = {
        logoUrl: data.logoUrl ?? null,
        faviconUrl: data.faviconUrl ?? null,
        primaryColor: data.primaryColor ?? '#0A0A0A',
        secondaryColor: data.secondaryColor ?? null,
        accentColor: data.accentColor ?? '#C6F24E',
        accentFont: data.accentFont ?? 'Space Grotesk',
        slogan: data.slogan ?? '',
      };
      setForm(saved);
      setInitial(saved);
      setSuccess(isTr ? 'Kaydedildi.' : 'Saved.');
    } catch (e) {
      setError(readable((e as Error).message, isTr ? 'Kaydedilemedi. Yeniden deneyin.' : 'Could not save. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setForm(initial);
    setError(null);
    setSuccess(null);
  };

  const handleRestoreDefaults = () => {
    setForm({ ...DEFAULT_FORM, logoUrl: form.logoUrl, faviconUrl: form.faviconUrl, slogan: form.slogan });
    setError(null);
    setSuccess(null);
  };

  // Main colour on the accent, unless the two are too close to read.
  const inkOn = (ground: string) =>
    contrast(form.primaryColor, ground) >= 3 ? form.primaryColor : contrast('#FFFFFF', ground) >= 4.5 ? '#FFFFFF' : '#111110';
  const previewInk = inkOn(form.accentColor || DEFAULT_FORM.accentColor);
  const previewFontFamily = FONT_FAMILY_MAP[form.accentFont] || FONT_FAMILY_MAP['Space Grotesk'];

  if (loading) {
    // Same size as the first card: title, two images, slogan.
    return (
      <div className="bz-card p-5 sm:p-6" aria-busy="true">
        <SkBox className="h-6 w-24" />
        <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="flex items-center gap-4">
              <SkBox className="h-16 w-16 rounded-[16px]" />
              <SkBox className="h-11 w-28 rounded-full" />
            </div>
          ))}
        </div>
        <SkBox className="mt-6 h-11 w-full rounded-full" />
      </div>
    );
  }

  const images = [
    {
      kind: 'logo' as const,
      label: 'Logo',
      hint: isTr ? 'PNG, JPG ya da SVG, en fazla 5 MB.' : 'PNG, JPG or SVG, at most 5 MB.',
      url: form.logoUrl,
      busy: uploadingLogo,
      input: logoInputRef,
      remove: () => setForm((prev) => ({ ...prev, logoUrl: null })),
    },
    {
      kind: 'favicon' as const,
      label: isTr ? 'Sekme simgesi' : 'Tab icon',
      hint: isTr ? 'Tarayıcı sekmesinde görünür, kare olsun.' : 'Shown in the browser tab, use a square image.',
      url: form.faviconUrl,
      busy: uploadingFavicon,
      input: faviconInputRef,
      remove: () => setForm((prev) => ({ ...prev, faviconUrl: null })),
    },
  ];
  const colours = [
    { key: 'primaryColor' as const, label: isTr ? 'Ana renk' : 'Main colour' },
    { key: 'accentColor' as const, label: isTr ? 'Vurgu rengi' : 'Accent colour' },
    { key: 'secondaryColor' as const, label: isTr ? 'İkinci renk (isteğe bağlı)' : 'Second colour (optional)' },
  ];

  return (
    <>
      <SettingsCard title={isTr ? 'Logo ve slogan' : 'Logo and slogan'}>
        <div className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
          {images.map((image) => (
            <div key={image.kind} className="min-w-0">
              <h4 className="text-[14px] font-medium text-pn-ink">{image.label}</h4>
              <p className="mt-0.5 text-[13px] leading-[1.45] text-pn-muted">{image.hint}</p>
              <div className="mt-3 flex items-center gap-4">
                {image.url && (
                  <img
                    src={image.url}
                    alt={image.label}
                    className={`h-16 w-16 shrink-0 rounded-[16px] object-contain ring-1 ring-pn-line ${image.busy ? 'opacity-50' : ''}`}
                  />
                )}
                <button
                  type="button"
                  onClick={() => image.input.current?.click()}
                  disabled={image.busy}
                  aria-busy={image.busy || undefined}
                  aria-label={
                    image.url
                      ? isTr ? `${image.label}: değiştir` : `${image.label}: change`
                      : isTr ? `${image.label}: yükle` : `${image.label}: upload`
                  }
                  className="bz-btn"
                >
                  {image.busy ? (isTr ? 'Yükleniyor' : 'Uploading') : image.url ? (isTr ? 'Değiştir' : 'Change') : isTr ? 'Yükle' : 'Upload'}
                </button>
                {image.url && (
                  <button
                    type="button"
                    onClick={image.remove}
                    aria-label={isTr ? `${image.label}: kaldır` : `${image.label}: remove`}
                    className="inline-flex min-h-[44px] items-center text-[14px] text-pn-ink underline underline-offset-4"
                  >
                    {isTr ? 'Kaldır' : 'Remove'}
                  </button>
                )}
              </div>
              <input
                ref={image.input}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUpload(image.kind, f);
                  e.target.value = '';
                }}
              />
            </div>
          ))}
          <Field
            className="sm:col-span-2"
            label={isTr ? 'Slogan (isteğe bağlı)' : 'Slogan (optional)'}
            hint={
              isTr
                ? `Kısa bir cümle, ${SLOGAN_MAX - form.slogan.length} karakter kaldı.`
                : `One short sentence, ${SLOGAN_MAX - form.slogan.length} characters left.`
            }
          >
            <input
              type="text"
              value={form.slogan}
              onChange={(e) => setForm((p) => ({ ...p, slogan: e.target.value.slice(0, SLOGAN_MAX) }))}
              maxLength={SLOGAN_MAX}
              className="bz-input w-full"
            />
          </Field>
        </div>
      </SettingsCard>

      <SettingsCard title={isTr ? 'Renkler ve yazı tipi' : 'Colours and font'}>
        <div className="grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-[minmax(0,1fr)_240px]">
          <div className="min-w-0 space-y-5">
            {colours.map((colour) => (
              <div key={colour.key}>
                <h4 className="mb-2 text-[14px] font-medium text-pn-ink">{colour.label}</h4>
                <ColorPicker
                  value={form[colour.key] || ''}
                  onChange={(hex) => setForm((p) => ({ ...p, [colour.key]: hex }))}
                  ariaLabel={colour.label}
                />
              </div>
            ))}
            <div>
              <h4 className="mb-2 text-[14px] font-medium text-pn-ink">{isTr ? 'Yazı tipi' : 'Font'}</h4>
              <PulseSelect
                value={form.accentFont}
                onChange={(value) => setForm((p) => ({ ...p, accentFont: value }))}
                options={FONT_OPTIONS.map((font) => ({
                  value: font,
                  label: font === 'system' ? (isTr ? 'Cihazın yazı tipi' : 'Device font') : font,
                }))}
                ariaLabel={isTr ? 'Yazı tipi' : 'Font'}
                className="w-full sm:w-[280px]"
              />
            </div>
          </div>

          {/* The business's own colours and font: customer data, not panel tokens. */}
          <figure className="self-start">
            <div
              className="flex min-h-[200px] flex-col items-center justify-center rounded-[20px] p-6 text-center"
              style={{
                background: form.accentColor || DEFAULT_FORM.accentColor,
                color: previewInk,
                border: `1px solid ${form.secondaryColor || 'transparent'}`,
              }}
            >
              <div
                className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full text-[18px] font-semibold"
                style={{ background: form.secondaryColor || '#FFFFFF', color: inkOn(form.secondaryColor || '#FFFFFF'), fontFamily: previewFontFamily }}
              >
                {form.logoUrl ? (
                  <img src={form.logoUrl} alt="" className="h-full w-full object-contain" />
                ) : (
                  initialOf(restaurantName, 'B')
                )}
              </div>
              <div className="mt-3 max-w-full break-words text-[20px] font-semibold leading-[1.15]" style={{ fontFamily: previewFontFamily }}>
                {restaurantName || (isTr ? 'İşletme adı' : 'Business name')}
              </div>
              {form.slogan && <div className="mt-1.5 max-w-full break-words text-[13px]">{form.slogan}</div>}
            </div>
            <figcaption className="mt-2 text-[13px] text-pn-muted">{isTr ? 'Önizleme' : 'Preview'}</figcaption>
          </figure>
        </div>

        <button
          type="button"
          onClick={handleRestoreDefaults}
          disabled={saving}
          className="mt-4 inline-flex min-h-[44px] items-center text-[14px] text-pn-ink underline underline-offset-4"
        >
          {isTr ? 'Varsayılan renklere dön' : 'Back to the default colours'}
        </button>
      </SettingsCard>

      <UnsavedChangesBar
        dirty={isDirty}
        saving={saving}
        onSave={handleSave}
        onReset={handleReset}
        error={error}
        success={isDirty ? null : success}
        locale={isTr ? 'tr' : 'en'}
      />
    </>
  );
}
