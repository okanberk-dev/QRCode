"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Field, PulseSelect } from "@/components/ui";
import { SECTORS, getSectorByLabel } from "@/lib/sectors";
import { SettingsCard } from "../SettingsCard";
import { UnsavedChangesBar } from "../UnsavedChangesBar";
import { restaurantSaveErrorMessage } from "../restaurant-status";

interface RestaurantData {
  id: string;
  name: string;
  slug: string;
  category: string;
  description: string | null;
  website: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  googlePlaceId: string | null;
  /** Review link (Platform links / Places search). Shown in the Google field
   *  when no Place ID is stored, so a linked business doesn't look unlinked. */
  googleReviewUrl?: string | null;
  notificationEmail: string | null;
  /** Phase 8c+ §38.26 — Owner-tanımlı hedef puan, Analytics 14-haftalık trend
   *  chart için. null = henüz ayarlanmadı (chart 4.0 fallback). */
  targetRating: number | null;
}

interface BusinessGeneralSettingsProps {
  restaurant: RestaurantData;
  locale?: "tr" | "en";
  /** Optional: parent receives the freshly persisted snapshot after save. */
  onSaved?: (next: RestaurantData) => void;
}

const DESCRIPTION_MAX = 280;
const NAME_MAX = 120;

interface FormState {
  name: string;
  slug: string;
  category: string;
  description: string;
  website: string;
  address: string;
  city: string;
  phone: string;
  googlePlaceId: string;
  notificationEmail: string;
  /** Empty string = "henüz ayarlanmadı" (DB null). Number-string parse save'de. */
  targetRating: string;
}

/** Google field value: stored Place ID → `placeid` from the review link →
 *  the review link itself. */
function googleInputFrom(r: RestaurantData): string {
  if (r.googlePlaceId?.trim()) return r.googlePlaceId;
  const url = r.googleReviewUrl?.trim();
  if (!url) return "";
  try {
    const placeId = new URL(url).searchParams.get("placeid");
    if (placeId) return placeId;
  } catch {
    /* not a URL — show as stored */
  }
  return url;
}

function toForm(r: RestaurantData, isTr: boolean): FormState {
  return {
    name: r.name ?? "",
    slug: r.slug ?? "",
    category: r.category ?? "Restoran",
    description: r.description ?? "",
    website: r.website ?? "",
    address: r.address ?? "",
    city: r.city ?? "",
    phone: r.phone ?? "",
    googlePlaceId: googleInputFrom(r),
    notificationEmail: r.notificationEmail ?? "",
    targetRating:
      typeof r.targetRating === "number" ? r.targetRating.toFixed(1).replace(".", isTr ? "," : ".") : "",
  };
}

function isDirty(a: FormState, b: FormState) {
  return (Object.keys(a) as (keyof FormState)[]).some((k) => a[k] !== b[k]);
}

/**
 * Section 1 — İşletmenin temel bilgileri (Genel Bilgiler).
 *
 * Field'lar tek bir `<form>` içinde, sticky `<UnsavedChangesBar>` `dirty`
 * olduğunda görünür. Sektör değişimi yalnız local form state'ini günceller;
 * parent kaydetten sonra `onSaved` ile haberdar olur.
 *
 * Aktiflik durumu (isActive) bilinçli olarak burada YOK — tek kontrol
 * Güvenlik sekmesinde. Bu form da `isActive` gönderiyordu; başka sekmede
 * yapılan devre dışı bırakma, burada eski değerle kaydedilince geri açılıyordu.
 */
export function BusinessGeneralSettings({
  restaurant,
  locale = "tr",
  onSaved,
}: BusinessGeneralSettingsProps) {
  const isTr = locale !== "en";
  const t = isTr ? COPY.tr : COPY.en;
  const root = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState<FormState>(() => toForm(restaurant, isTr));
  const [initial, setInitial] = useState<FormState>(() => toForm(restaurant, isTr));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof FormState, string>>>({});

  // Resync ONLY when a different business is loaded. Keying on the object
  // re-ran after every parent merge (our own onSaved, another section's
  // save), which wiped unsaved edits and the "Kaydedildi" confirmation.
  useEffect(() => {
    const next = toForm(restaurant, isTr);
    setForm(next);
    setInitial(next);
    setFieldErrors({});
    setError(null);
    setSuccess(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurant.id]);

  const dirty = useMemo(() => isDirty(form, initial), [form, initial]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    if (success) setSuccess(null);
  };

  const validate = (): boolean => {
    const next: Partial<Record<keyof FormState, string>> = {};
    if (!form.name.trim()) next.name = t.nameRequired;
    else if (form.name.length > NAME_MAX) next.name = t.maxChars(NAME_MAX);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug)) {
      next.slug = t.slugInvalid;
    }
    if (form.description.length > DESCRIPTION_MAX) {
      next.description = t.maxChars(DESCRIPTION_MAX);
    }
    if (form.website.trim()) {
      try {
        const u = new URL(form.website.trim());
        if (!/^https?:$/.test(u.protocol)) next.website = t.websiteProtocol;
      } catch {
        next.website = t.urlInvalid;
      }
    }
    if (form.notificationEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.notificationEmail.trim())) {
      next.notificationEmail = t.emailInvalid;
    }
    // Phase 8c+ §38.26 — targetRating range validation (1.0–5.0).
    const targetRaw = form.targetRating.trim();
    if (targetRaw) {
      const parsed = Number(targetRaw.replace(',', '.'));
      if (!Number.isFinite(parsed) || parsed < 1 || parsed > 5) {
        next.targetRating = t.targetRange;
      }
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSave = async () => {
    if (saving) return;
    if (!validate()) {
      setError(t.checkFields);
      window.requestAnimationFrame(() => root.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      // Phase 8c+ §38.26 — boş input → null (henüz ayarlanmadı), aksi halde
      // 1.0–5.0 arası float (validate guard zaten çalıştı).
      const targetRaw = form.targetRating.trim();
      const targetRatingValue = targetRaw
        ? Math.round(Number(targetRaw.replace(',', '.')) * 10) / 10
        : null;

      const payload = {
        name: form.name.trim(),
        slug: form.slug.trim(),
        category: form.category,
        description: form.description.trim().slice(0, DESCRIPTION_MAX) || null,
        website: form.website.trim() || null,
        address: form.address.trim() || null,
        city: form.city.trim() || null,
        phone: form.phone.trim() || null,
        notificationEmail: form.notificationEmail.trim() || null,
        targetRating: targetRatingValue,
        // Google is sent only when the owner edited it: the field may be
        // showing the existing review link, and re-sending it on every save
        // would rewrite that link. Clearing the field removes the link.
        ...(form.googlePlaceId.trim() !== initial.googlePlaceId.trim()
          ? form.googlePlaceId.trim()
            ? { googlePlaceId: form.googlePlaceId.trim() }
            : { googlePlaceId: null, googleReviewUrl: null }
          : {}),
      };
      const res = await fetch(`/api/restaurants/${restaurant.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(restaurantSaveErrorMessage(data, locale, t.saveFailed));
      }
      const updated = await res.json();
      setInitial(form);
      setSuccess(t.saved);
      onSaved?.({
        ...restaurant,
        ...payload,
        ...updated,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : t.saveFailed;
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setForm(initial);
    setFieldErrors({});
    setError(null);
    setSuccess(null);
  };

  const sectorOption = useMemo(() => getSectorByLabel(form.category), [form.category]);

  return (
    <div ref={root} className="space-y-3">
      <SettingsCard title={t.identityTitle}>
        <div className="space-y-5">
          <Field label={t.name} error={fieldErrors.name}>
            <input
              className="bz-input w-full"
              type="text"
              value={form.name}
              maxLength={NAME_MAX}
              onChange={(e) => set("name", e.target.value)}
              autoComplete="organization"
              enterKeyHint="next"
              aria-required
            />
          </Field>
          <Field label={t.sector}>
            <PulseSelect
              value={sectorOption?.id ?? "diger"}
              onChange={(value) => {
                const opt = SECTORS.find((s) => s.id === value);
                if (opt) set("category", opt.label);
              }}
              options={SECTORS.map((s) => ({ value: s.id, label: isTr ? s.display.tr : s.display.en }))}
              ariaLabel={t.sector}
              className="w-full sm:w-[280px]"
            />
          </Field>
          <Field
            label={t.description}
            hint={t.descHint(DESCRIPTION_MAX - form.description.length)}
            error={fieldErrors.description}
          >
            <textarea
              className="bz-input w-full"
              rows={3}
              value={form.description}
              maxLength={DESCRIPTION_MAX}
              onChange={(e) => set("description", e.target.value.slice(0, DESCRIPTION_MAX))}
              style={{ resize: "vertical", minHeight: 88 }}
            />
          </Field>
          <Field label={t.slug} hint={t.slugHint} error={fieldErrors.slug}>
            <input
              className="bz-input w-full"
              type="text"
              value={form.slug}
              onChange={(e) => set("slug", e.target.value.toLowerCase())}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </Field>
        </div>
      </SettingsCard>

      <SettingsCard title={t.contactTitle}>
        <div className="grid grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-2">
          <Field label={t.notificationEmail} hint={t.notificationHint} error={fieldErrors.notificationEmail} className="sm:col-span-2">
            <input
              className="bz-input w-full"
              type="email"
              value={form.notificationEmail}
              onChange={(e) => set("notificationEmail", e.target.value)}
              autoComplete="email"
              inputMode="email"
              enterKeyHint="next"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </Field>
          <Field label={t.phone} error={fieldErrors.phone}>
            <input
              className="bz-input w-full"
              type="tel"
              value={form.phone}
              onChange={(e) => set("phone", e.target.value)}
              autoComplete="tel"
              inputMode="tel"
              enterKeyHint="next"
            />
          </Field>
          <Field label={t.website} error={fieldErrors.website}>
            <input
              className="bz-input w-full"
              type="url"
              value={form.website}
              onChange={(e) => set("website", e.target.value)}
              placeholder="https://"
              autoComplete="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </Field>
          <Field label={t.address}>
            <input
              className="bz-input w-full"
              type="text"
              value={form.address}
              onChange={(e) => set("address", e.target.value)}
              autoComplete="street-address"
            />
          </Field>
          <Field label={t.city}>
            <input
              className="bz-input w-full"
              type="text"
              value={form.city}
              onChange={(e) => set("city", e.target.value)}
              autoComplete="address-level2"
            />
          </Field>
        </div>
      </SettingsCard>

      {/* Two rarely touched fields: the Google identity (searched for on the
          platform page) and the goal line of the rating chart. */}
      <SettingsCard title={t.moreTitle}>
        <div className="space-y-5">
          <Field label={t.placeId} hint={t.placeIdHint}>
            <input
              className="bz-input w-full"
              type="text"
              value={form.googlePlaceId}
              onChange={(e) => set("googlePlaceId", e.target.value)}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </Field>
          <Field label={t.targetLabel} error={fieldErrors.targetRating} hint={t.targetHint}>
            <input
              className="bz-input w-[120px]"
              type="text"
              inputMode="decimal"
              value={form.targetRating}
              maxLength={4}
              onChange={(e) => set("targetRating", e.target.value)}
              placeholder={isTr ? "4,5" : "4.5"}
            />
          </Field>
        </div>
      </SettingsCard>

      <UnsavedChangesBar
        dirty={dirty}
        saving={saving}
        onSave={handleSave}
        onReset={handleReset}
        error={error}
        success={dirty ? null : success}
        locale={locale}
      />
    </div>
  );
}

const COPY = {
  tr: {
    nameRequired: "İşletme adını yazın.",
    maxChars: (n: number) => `En fazla ${n} karakter.`,
    slugInvalid: "Küçük harf, rakam ve tire kullanın.",
    websiteProtocol: "Adres https:// ile başlamalı.",
    urlInvalid: "Geçerli bir adres yazın.",
    emailInvalid: "Geçerli bir e-posta yazın.",
    targetRange: "1 ile 5 arasında bir sayı yazın.",
    checkFields: "İşaretli alanları düzeltin.",
    saveFailed: "Kaydedilemedi.",
    saved: "Kaydedildi.",
    identityTitle: "İşletme",
    name: "İşletme adı",
    slug: "Sayfa adresi",
    slugHint: "Müşteri sayfanızın adresinin son kısmı. Değiştirirseniz eski QR kodları çalışmaz.",
    sector: "Sektör",
    description: "Kısa açıklama (isteğe bağlı)",
    descHint: (left: number) => `Bir iki cümle yeter, ${left} karakter kaldı.`,
    contactTitle: "İletişim",
    phone: "Telefon",
    notificationEmail: "Bildirim e-postası",
    notificationHint: "Düşük puan uyarıları bu adrese gider.",
    address: "Adres",
    city: "Şehir",
    website: "Web sitesi",
    moreTitle: "Google ve puan hedefi",
    placeId: "Google işletme kimliği",
    placeIdHint: "Platform bağlantıları sayfasında işletmenizi aratıp seçtiğinizde kendiliğinden dolar.",
    targetLabel: "Puan hedefi",
    targetHint: "Analitik grafiğindeki hedef çizgisi. Boşsa 4,0 kullanılır.",
  },
  en: {
    nameRequired: "Enter the business name.",
    maxChars: (n: number) => `At most ${n} characters.`,
    slugInvalid: "Use lowercase letters, numbers and hyphens.",
    websiteProtocol: "The address must start with https://.",
    urlInvalid: "Enter a valid address.",
    emailInvalid: "Enter a valid email.",
    targetRange: "Enter a number between 1 and 5.",
    checkFields: "Correct the marked fields.",
    saveFailed: "Could not save.",
    saved: "Saved.",
    identityTitle: "Business",
    name: "Business name",
    slug: "Page address",
    slugHint: "The last part of your customer page's address. If you change it, old QR codes stop working.",
    sector: "Sector",
    description: "Short description (optional)",
    descHint: (left: number) => `A sentence or two, ${left} characters left.`,
    contactTitle: "Contact",
    phone: "Phone",
    notificationEmail: "Notification email",
    notificationHint: "Low rating alerts go to this address.",
    address: "Address",
    city: "City",
    website: "Website",
    moreTitle: "Google and rating goal",
    placeId: "Google business ID",
    placeIdHint: "Filled in by itself when you search for and pick your business under Platform links.",
    targetLabel: "Rating goal",
    targetHint: "The goal line on the Analytics chart. Left empty, 4.0 is used.",
  },
};

export default BusinessGeneralSettings;
