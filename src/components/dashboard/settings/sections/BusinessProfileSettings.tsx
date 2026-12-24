"use client";

import { useEffect, useRef, useState } from "react";
import { AlertBanner, Field, PulseSelect } from "@/components/ui";
import { SkBox } from "@/components/ui/skeletons/PageSkeleton";
import { PLAN_LABELS } from "@/lib/constants";
import { FREE_PLAN, FREE_TIER } from "@/lib/free-tier";
import { resolveDisplayTimeZone } from "@/lib/timezone";
import type { Locale } from "@/lib/translations";
import { SettingsCard } from "../SettingsCard";

interface BusinessProfileSettingsProps {
  locale?: Locale;
}

/** Plan names of accounts without a plan tier (src/lib/constants.ts). */
function planText(plan: string | null, trialEndsAt: string | null, isTr: boolean): string | null {
  const lang = isTr ? "tr" : "en";
  if (plan === "trial") {
    const days = trialEndsAt ? Math.max(0, Math.ceil((Date.parse(trialEndsAt) - Date.now()) / 86_400_000)) : null;
    if (days === null) return PLAN_LABELS.trial[lang];
    if (isTr) return `Deneme, ${days} gün kaldı`;
    return `Trial, ${days} ${days === 1 ? "day" : "days"} left`;
  }
  if (plan === FREE_PLAN) return isTr ? FREE_TIER.nameTr : FREE_TIER.nameEn;
  if (plan === "team") return isTr ? "Ekip üyesi" : "Team member";
  return plan ? (PLAN_LABELS[plan]?.[lang] ?? null) : null;
}

/**
 * Hesabım → Profil: who the account belongs to (name, e-mail, phone, job) and
 * the panel's language. Password and sessions are in the Security tab.
 *
 * The time zone column (`User.timezone`) has no field here: times in the
 * panel and in e-mails follow the business (CLAUDE.md §46), so the field
 * changed nothing.
 */
export function BusinessProfileSettings({ locale = "tr" }: BusinessProfileSettingsProps) {
  const isTr = locale === "tr";
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string }>({});
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [position, setPosition] = useState("");
  const [emailVerified, setEmailVerified] = useState(false);
  // What is saved: the line at the top does not follow the typing.
  const [saved, setSaved] = useState<{ name: string; email: string; plan: string | null; since: string | null }>({
    name: "",
    email: "",
    plan: null,
    since: null,
  });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/user/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setName(data.name ?? "");
        setEmail(data.email ?? "");
        setPhoneNumber(data.phoneNumber ?? "");
        setPosition(data.position ?? "");
        setEmailVerified(Boolean(data.emailVerified));
        setSaved({
          name: data.name ?? "",
          email: data.email ?? "",
          plan: planText(data.plan ?? null, data.trialEndsAt ?? null, isTr),
          since: data.createdAt
            ? new Date(data.createdAt).toLocaleDateString(isTr ? "tr-TR" : "en-US", {
                year: "numeric",
                month: "long",
                timeZone: resolveDisplayTimeZone(),
              })
            : null,
        });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isTr]);

  useEffect(() => {
    if (!success) return;
    const t = setTimeout(() => setSuccess(null), 4000);
    return () => clearTimeout(t);
  }, [success]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const missing = {
      name: name.trim() ? undefined : isTr ? "Adınızı yazın." : "Enter your name.",
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
        ? undefined
        : isTr
          ? "Geçerli bir e-posta yazın."
          : "Enter a valid email.",
    };
    setFieldErrors(missing);
    if (missing.name || missing.email) {
      (missing.name ? nameRef : emailRef).current?.focus();
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          // Empty clears the field on the server.
          phoneNumber: phoneNumber.trim(),
          position: position.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || (isTr ? "Güncelleme sırasında hata oluştu." : "Update failed."));
      } else {
        setSaved((prev) => ({ ...prev, name: name.trim(), email: email.trim() }));
        setSuccess(isTr ? "Kaydedildi." : "Saved.");
      }
    } catch {
      setError(isTr ? "Bağlantı hatası." : "Connection error.");
    } finally {
      setSaving(false);
    }
  };

  const handleLocaleChange = async (next: string) => {
    if (next === locale) return;
    try {
      const res = await fetch("/api/user/locale", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: next }),
      });
      if (res.ok) {
        // Reload at the new locale prefix; preserve current section.
        window.location.href = `/${next}/dashboard/account?section=profile`;
      } else {
        setError(isTr ? "Dil değiştirilemedi." : "Could not switch language.");
      }
    } catch {
      setError(isTr ? "Bağlantı hatası." : "Connection error.");
    }
  };

  if (loading) {
    // Same size as the form below, then the language card.
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="bz-card p-5 sm:p-6">
          <SkBox className="h-6 w-40" />
          <SkBox className="mt-2 h-4 w-52 max-w-full" />
          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <SkBox className="h-4 w-20" />
                <SkBox className="h-11 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>
        <div className="bz-card space-y-3 p-5 sm:p-6">
          <SkBox className="h-6 w-28" />
          <SkBox className="h-11 w-full rounded-full md:w-[260px]" />
        </div>
      </div>
    );
  }

  const meta = [
    saved.plan,
    saved.since ? (isTr ? `Kayıt: ${saved.since}` : `Joined ${saved.since}`) : null,
  ].filter(Boolean);

  return (
    <div className="space-y-3">
      {error && (
        <AlertBanner kind="danger" onDismiss={() => setError(null)}>
          {error}
        </AlertBanner>
      )}

      <form onSubmit={handleSubmit} noValidate className="bz-card p-5 sm:p-6">
        <h3 className="pn-card-title truncate text-pn-ink">{saved.name || saved.email}</h3>
        {meta.length > 0 && <p className="mt-1 text-[14px] text-pn-muted">{meta.join(". ")}</p>}

        <div className="mt-6 grid grid-cols-1 gap-x-4 gap-y-5 md:grid-cols-2">
          <Field label={isTr ? "Ad soyad" : "Full name"} error={fieldErrors.name}>
            <input
              ref={nameRef}
              type="text"
              aria-required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setFieldErrors((prev) => ({ ...prev, name: undefined }));
              }}
              className="bz-input w-full"
              autoComplete="name"
              autoCapitalize="words"
              enterKeyHint="next"
            />
          </Field>
          <Field
            error={fieldErrors.email}
            label={
              <span className="flex items-center justify-between gap-2">
                {isTr ? "E-posta" : "Email"}
                {emailVerified && (
                  <span className="text-[13px] font-normal text-pn-positive">{isTr ? "Doğrulandı" : "Verified"}</span>
                )}
              </span>
            }
          >
            <input
              ref={emailRef}
              type="email"
              aria-required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setFieldErrors((prev) => ({ ...prev, email: undefined }));
              }}
              className="bz-input w-full"
              autoComplete="email"
              inputMode="email"
              enterKeyHint="next"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </Field>
          <Field label={isTr ? "Telefon (isteğe bağlı)" : "Phone (optional)"}>
            <input
              type="tel"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              className="bz-input w-full"
              autoComplete="tel"
              maxLength={32}
              inputMode="tel"
              enterKeyHint="next"
            />
          </Field>
          <Field label={isTr ? "Göreviniz (isteğe bağlı)" : "Your role (optional)"}>
            <input
              type="text"
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              className="bz-input w-full"
              autoComplete="organization-title"
              maxLength={100}
            />
          </Field>
        </div>

        <div className="mt-6 flex min-h-[44px] flex-wrap items-center gap-x-4 gap-y-2">
          <button type="submit" disabled={saving} aria-busy={saving || undefined} className="bz-btn-primary">
            {isTr ? "Kaydet" : "Save"}
          </button>
          <p role="status" className="text-[14px] text-pn-positive">
            {success ?? ""}
          </p>
        </div>
      </form>

      <SettingsCard
        title={isTr ? "Panel dili" : "Panel language"}
        description={
          isTr
            ? "Yalnız sizin gördüğünüz paneli değiştirir, müşteri sayfasını değil."
            : "Changes only the panel you see, not the customer page."
        }
      >
        <PulseSelect
          value={locale}
          onChange={handleLocaleChange}
          options={[
            { value: "tr", label: "Türkçe" },
            { value: "en", label: "English" },
          ]}
          ariaLabel={isTr ? "Panel dili" : "Panel language"}
          className="md:w-[260px]"
        />
      </SettingsCard>
    </div>
  );
}

export default BusinessProfileSettings;
