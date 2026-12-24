"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Field, APSwitch } from "@/components/ui";
import { SettingsCard } from "../SettingsCard";
import { UnsavedChangesBar } from "../UnsavedChangesBar";
import { restaurantSaveErrorMessage } from "../restaurant-status";

interface RestaurantData {
  id: string;
  workingHours: string | null;
  temporarilyClosed: boolean;
  closedReason: string | null;
}

interface BusinessOperationalSettingsProps {
  restaurant: RestaurantData;
  locale?: "tr" | "en";
  onSaved?: (partial: Partial<RestaurantData>) => void;
}

interface FormState {
  /** "HH:MM", both empty = no hours shown. Stored as "08:00-22:00". */
  opens: string;
  closes: string;
  temporarilyClosed: boolean;
  closedReason: string;
}

const REASON_MAX = 500;

function toForm(r: RestaurantData): FormState {
  return {
    opens: /^(\d{2}:\d{2})-(\d{2}:\d{2})$/.exec(r.workingHours?.trim() ?? "")?.[1] ?? "",
    closes: /^(\d{2}:\d{2})-(\d{2}:\d{2})$/.exec(r.workingHours?.trim() ?? "")?.[2] ?? "",
    temporarilyClosed: r.temporarilyClosed,
    closedReason: r.closedReason ?? "",
  };
}

function isDirty(a: FormState, b: FormState) {
  return (
    a.opens !== b.opens ||
    a.closes !== b.closes ||
    a.temporarilyClosed !== b.temporarilyClosed ||
    a.closedReason !== b.closedReason
  );
}

/** Opening hours (one range for every day) and the "temporarily closed" switch. */
export function BusinessOperationalSettings({
  restaurant,
  locale = "tr",
  onSaved,
}: BusinessOperationalSettingsProps) {
  const t = locale === "en" ? COPY.en : COPY.tr;
  const [form, setForm] = useState<FormState>(() => toForm(restaurant));
  const [initial, setInitial] = useState<FormState>(() => toForm(restaurant));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const opensRef = useRef<HTMLInputElement>(null);
  const closesRef = useRef<HTMLInputElement>(null);
  const [hoursError, setHoursError] = useState<string | null>(null);

  // Resync only when another business is loaded — keying on the object made
  // our own onSaved (parent merge → new object) clear the success banner and
  // any other section's save wipe unsaved edits here.
  useEffect(() => {
    const next = toForm(restaurant);
    setForm(next);
    setInitial(next);
    setHoursError(null);
    setError(null);
    setSuccess(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurant.id]);

  const dirty = useMemo(() => isDirty(form, initial), [form, initial]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (success) setSuccess(null);
    if (key === "opens" || key === "closes") setHoursError(null);
  };

  const validate = (): boolean => {
    if (Boolean(form.opens) !== Boolean(form.closes)) {
      setHoursError(t.hoursBoth);
      return false;
    }
    return true;
  };

  const handleSave = async () => {
    if (saving) return;
    if (!validate()) {
      setError(t.hoursBoth);
      window.requestAnimationFrame(() => (form.opens ? closesRef : opensRef).current?.focus());
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const payload: Partial<RestaurantData> = {
        // Only when it was edited: an older free-text value we cannot show in
        // the two time fields must survive a save of the switch below.
        ...(form.opens !== initial.opens || form.closes !== initial.closes
          ? { workingHours: form.opens && form.closes ? `${form.opens}-${form.closes}` : null }
          : {}),
        temporarilyClosed: form.temporarilyClosed,
        closedReason: form.closedReason.trim().slice(0, REASON_MAX) || null,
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
    setHoursError(null);
    setError(null);
    setSuccess(null);
  };

  return (
    <div className="space-y-3">
      <SettingsCard title={t.hoursTitle} description={t.hoursDesc}>
        <div className="grid max-w-[360px] grid-cols-2 gap-3">
          <Field label={t.opens}>
            <input
              ref={opensRef}
              className="bz-input w-full"
              type="time"
              value={form.opens}
              onChange={(e) => set("opens", e.target.value)}
              aria-invalid={hoursError && !form.opens ? true : undefined}
            />
          </Field>
          <Field label={t.closes}>
            <input
              ref={closesRef}
              className="bz-input w-full"
              type="time"
              value={form.closes}
              onChange={(e) => set("closes", e.target.value)}
              aria-invalid={hoursError && !form.closes ? true : undefined}
            />
          </Field>
        </div>
        {(form.opens || form.closes) && (
          <button
            type="button"
            onClick={() => {
              setForm((prev) => ({ ...prev, opens: "", closes: "" }));
              setHoursError(null);
              setSuccess(null);
            }}
            className="mt-2 inline-flex min-h-[44px] items-center text-[14px] text-pn-ink underline underline-offset-4"
          >
            {t.clearHours}
          </button>
        )}
      </SettingsCard>

      <SettingsCard>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="pn-card-title text-pn-ink">{t.closedTitle}</h3>
            <p className="mt-1 max-w-[62ch] text-[14px] leading-[1.5] text-pn-muted">{t.closedDesc}</p>
          </div>
          <APSwitch
            checked={form.temporarilyClosed}
            onChange={(next) => set("temporarilyClosed", next)}
            ariaLabel={t.closedTitle}
            className="shrink-0"
          />
        </div>
        {form.temporarilyClosed && (
          <Field label={t.reasonLabel} className="mt-5">
            <textarea
              className="bz-input w-full"
              rows={3}
              value={form.closedReason}
              maxLength={REASON_MAX}
              onChange={(e) => set("closedReason", e.target.value.slice(0, REASON_MAX))}
              placeholder={t.reasonPlaceholder}
              style={{ resize: "vertical", minHeight: 88 }}
            />
          </Field>
        )}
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
    hoursBoth: "Açılış ve kapanış saatini birlikte yazın.",
    saveFailed: "Kaydedilemedi.",
    saved: "Kaydedildi.",
    hoursTitle: "Her gün",
    hoursDesc: "Dijital menünüzün altında görünür. Boş bırakırsanız saat yazmaz.",
    opens: "Açılış",
    closes: "Kapanış",
    clearHours: "Saatleri kaldır",
    closedTitle: "Geçici olarak kapalı",
    closedDesc: "Tatil ya da tadilat sırasında açın. Müşteri sayfası kapalı olduğunuzu söyler.",
    reasonLabel: "Müşteriye not (isteğe bağlı)",
    reasonPlaceholder: "Yıllık tatildeyiz, 15 Ekim’de açıyoruz.",
  },
  en: {
    hoursBoth: "Enter both the opening and the closing time.",
    saveFailed: "Could not save.",
    saved: "Saved.",
    hoursTitle: "Every day",
    hoursDesc: "Shown at the bottom of your digital menu. Leave empty to show no hours.",
    opens: "Opens",
    closes: "Closes",
    clearHours: "Remove hours",
    closedTitle: "Temporarily closed",
    closedDesc: "Turn on during a holiday or renovation. The customer page says you are closed.",
    reasonLabel: "Note to customers (optional)",
    reasonPlaceholder: "We are on our annual break and reopen on 15 October.",
  },
};

export default BusinessOperationalSettings;
