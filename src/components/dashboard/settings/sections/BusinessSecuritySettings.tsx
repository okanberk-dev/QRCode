"use client";

import { useEffect, useMemo, useState } from "react";
import { APSwitch } from "@/components/ui";
import { SettingsCard } from "../SettingsCard";
import { UnsavedChangesBar } from "../UnsavedChangesBar";
import {
  SuspendedByAdminNotice,
  isSuspendedByAdminError,
  restaurantSaveErrorMessage,
} from "../restaurant-status";

interface RestaurantData {
  id: string;
  isActive: boolean;
  /** Set when a superadmin paused the business — owner cannot reactivate. */
  suspendedByAdmin?: boolean;
}

interface BusinessSecuritySettingsProps {
  restaurant: RestaurantData;
  locale?: "tr" | "en";
  onSaved?: (partial: Partial<RestaurantData>) => void;
  /** Opens the "Çalışma saatleri" tab, where "geçici kapalı" lives. When
   *  omitted the pointer to it is shown as plain text. */
  onOpenHours?: () => void;
}

interface FormState {
  isActive: boolean;
}

function toForm(r: RestaurantData): FormState {
  return { isActive: r.isActive };
}

function isDirty(a: FormState, b: FormState) {
  return a.isActive !== b.isActive;
}

/**
 * "Durum ve silme" → İşletme durumu (isActive APSwitch). The only control in
 * the panel that turns a business off and back on (the one-way "devre dışı
 * bırak" button that used to sit in the danger zone was removed).
 *
 * Admin duraklatması (`suspendedByAdmin`) varken switch kilitlenir — owner
 * PUT `{ isActive: true }` zaten 403 `SUSPENDED_BY_ADMIN` döner.
 *
 * KVKK aydınlatma + açık rıza metinleri Buaze tarafından merkezi olarak
 * yönetilir (`LegalDocument` modeli + `/admin/legal-documents`); işletme
 * sahibi düzenlemez ve "metin eksik" uyarısı çıkmaz. Salt-okunur özet
 * `BusinessLegalSettings` bölümünde gösterilir.
 *
 * 2FA + Aktif Oturumlar + API Anahtarları kartları kullanıcı talebiyle
 * kaldırıldı (mevcut kullanıcı tabanına yakın değil; ileride bağımsız
 * feature olarak yeniden değerlendirilir). Backend endpoint'leri
 * (/api/account/2fa/*, /api/account/sessions, /api/api-keys) korundu;
 * component dosyaları silindi — yeniden bağlamak için git history.
 */
export function BusinessSecuritySettings({
  restaurant,
  locale = "tr",
  onSaved,
  onOpenHours,
}: BusinessSecuritySettingsProps) {
  const t = locale === "en" ? COPY.en : COPY.tr;
  const suspended = restaurant.suspendedByAdmin === true;
  const [form, setForm] = useState<FormState>(() => toForm(restaurant));
  const [initial, setInitial] = useState<FormState>(() => toForm(restaurant));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Resync on a different business or when another surface (Tehlikeli bölge)
  // changed `isActive` — not on every parent object identity change.
  useEffect(() => {
    const next = toForm(restaurant);
    setForm(next);
    setInitial(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurant.id, restaurant.isActive]);

  const dirty = useMemo(() => isDirty(form, initial), [form, initial]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (success) setSuccess(null);
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const payload: Partial<RestaurantData> = {
        isActive: form.isActive,
      };
      const res = await fetch(`/api/restaurants/${restaurant.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (isSuspendedByAdminError(data)) {
          // Our snapshot was stale (admin paused after load): drop the edit
          // and lock every status control via the parent.
          setForm(initial);
          onSaved?.({ suspendedByAdmin: true });
        }
        throw new Error(restaurantSaveErrorMessage(data, locale, t.saveFailed));
      }
      setInitial(form);
      setSuccess(t.saved);
      onSaved?.(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setForm(initial);
    setError(null);
    setSuccess(null);
  };

  return (
    <div className="space-y-3">
      {suspended && <SuspendedByAdminNotice locale={locale} />}

      <SettingsCard>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="pn-card-title text-pn-ink">{form.isActive ? t.stateActive : t.stateDisabled}</h3>
            <p className="mt-1 max-w-[62ch] text-[14px] leading-[1.5] text-pn-muted">{t.cardDesc}</p>
          </div>
          <APSwitch
            checked={form.isActive}
            onChange={(next) => set("isActive", next)}
            locked={suspended}
            ariaLabel={t.switchAria}
            className="shrink-0"
          />
        </div>
        {/* "Geçici kapalı" is a different control in another section; point to
            it so an owner closing for a holiday does not disable the page. */}
        <p className="mt-4 text-[14px] leading-[1.5] text-pn-muted">
          {t.closedHint}{" "}
          {onOpenHours && (
            <button
              type="button"
              onClick={onOpenHours}
              className="-my-3 inline-flex min-h-[44px] items-center text-pn-ink underline underline-offset-4"
            >
              {t.closedHintLink}
            </button>
          )}
        </p>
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
    saveFailed: "Kaydedilemedi.",
    saved: "Kaydedildi.",
    cardDesc: "Kapattığınızda müşteri sayfası açılmaz ve puan alınmaz. İstediğiniz zaman yeniden açarsınız.",
    switchAria: "İşletme açık",
    stateActive: "İşletme açık",
    stateDisabled: "İşletme durduruldu",
    closedHint: "Tatil ya da tadilat için durdurmanız gerekmez.",
    closedHintLink: "Geçici kapalı ayarına gidin",
  },
  en: {
    saveFailed: "Could not save.",
    saved: "Saved.",
    cardDesc: "When off, the customer page does not open and takes no ratings. You can turn it back on any time.",
    switchAria: "Business is on",
    stateActive: "Business is on",
    stateDisabled: "Business is paused",
    closedHint: "You do not need this for a holiday or renovation.",
    closedHintLink: "Go to temporarily closed",
  },
};

export default BusinessSecuritySettings;
