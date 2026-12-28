"use client";

import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { AlertBanner, Avatar, Field, PulseSelect } from "@/components/ui";
import { SkBox } from "@/components/ui/skeletons/PageSkeleton";
import { PLAN_LABELS } from "@/lib/constants";
import { UNASSIGNED_PLAN, type AccountStatus } from "@/lib/account-status";
import { FREE_TIER } from "@/lib/free-tier";
import { resolveDisplayTimeZone } from "@/lib/timezone";
import type { Locale } from "@/lib/translations";

interface BusinessProfileSettingsProps {
  locale?: Locale;
}

interface Membership {
  status: AccountStatus;
  nameTr: string | null;
  nameEn: string | null;
}

/** The membership line: the same standing as Faturalama and Modüller. */
function planText(plan: string | null, trialEndsAt: string | null, membership: Membership | null, isTr: boolean): string | null {
  const lang = isTr ? "tr" : "en";
  if (plan === "team") return isTr ? "Ekip üyesi" : "Team member";
  if (membership?.status === "trial") {
    const days = trialEndsAt ? Math.max(0, Math.ceil((Date.parse(trialEndsAt) - Date.now()) / 86_400_000)) : null;
    if (days === null) return PLAN_LABELS.trial[lang];
    if (isTr) return `Deneme, ${days} gün kaldı`;
    return `Trial, ${days} ${days === 1 ? "day" : "days"} left`;
  }
  if (membership?.status === "free") return isTr ? FREE_TIER.nameTr : FREE_TIER.nameEn;
  if (membership?.status === "unassigned") return UNASSIGNED_PLAN[lang];
  if (!membership || membership.status === "none") return null;
  return (isTr ? membership.nameTr : membership.nameEn) || membership.nameTr;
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
          plan: planText(data.plan ?? null, data.trialEndsAt ?? null, data.membership ?? null, isTr),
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
        setSuccess(isTr ? "Profiliniz güncellendi." : "Your profile was updated.");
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
    // Shape-matching skeleton: who it is + the form, then the language card.
    return (
      <div className="space-y-2.5" aria-busy="true">
        <div className="bz-card space-y-5 p-5 sm:p-6">
          <div className="flex items-center gap-4 border-b border-pn-line pb-5">
            <SkBox className="h-[52px] w-[52px] shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <SkBox className="h-5 w-40" />
              <SkBox className="h-3.5 w-52 max-w-full" />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <SkBox className="h-3.5 w-20" />
                <SkBox className="h-11 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>
        <div className="bz-card space-y-3 p-5 sm:p-6">
          <SkBox className="h-5 w-28" />
          <SkBox className="h-11 w-full rounded-full md:w-[260px]" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {error && (
        <AlertBanner kind="danger" onDismiss={() => setError(null)}>
          {error}
        </AlertBanner>
      )}
      {success && (
        <AlertBanner kind="success" onDismiss={() => setSuccess(null)}>
          {success}
        </AlertBanner>
      )}

      <form onSubmit={handleSubmit} className="bz-card space-y-5 p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-pn-line pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <Avatar size={52} name={saved.name || saved.email} />
            <div className="min-w-0">
              <h3 className="pn-card-title truncate">{saved.name || saved.email}</h3>
              {saved.name && <p className="mt-0.5 truncate text-[13px] text-pn-muted">{saved.email}</p>}
            </div>
          </div>
          {(saved.plan || saved.since) && (
            <div className="text-[13px] leading-[1.5] sm:shrink-0 sm:text-right">
              {saved.plan && <p className="font-medium text-pn-ink">{saved.plan}</p>}
              {saved.since && (
                <p className="text-pn-muted">{isTr ? `Üyelik başlangıcı: ${saved.since}` : `Member since ${saved.since}`}</p>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label={isTr ? "Ad Soyad" : "Full name"} required>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="bz-input w-full"
              autoComplete="name"
              autoCapitalize="words"
              enterKeyHint="next"
            />
          </Field>
          {/* The required asterisk is part of the label here: Field appends
              its own after the label node, and with the full-width flex row
              (name ↔ "Verified") it wrapped onto a second line, pushing this
              input below the "Ad Soyad" one. The input's own `required`
              still exposes the requirement to assistive tech. */}
          <Field
            label={
              <span className="flex items-center justify-between gap-2">
                <span>
                  {isTr ? "E-posta" : "Email"}
                  <span style={{ color: "#DC2626", marginLeft: 4 }} aria-hidden="true">
                    *
                  </span>
                </span>
                {emailVerified && (
                  <span
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-pn-positive"
                    title={isTr ? "E-posta doğrulandı" : "Email verified"}
                  >
                    <Check size={10} strokeWidth={2.5} />
                    {isTr ? "Doğrulandı" : "Verified"}
                  </span>
                )}
              </span>
            }
          >
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="bz-input w-full"
              autoComplete="email"
              inputMode="email"
              enterKeyHint="next"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </Field>
          <Field
            label={isTr ? "Telefon" : "Phone"}
            hint={
              isTr
                ? "İsteğe bağlı. Destek ekibimiz gerekirse buradan arar."
                : "Optional. Our support team calls this number if needed."
            }
          >
            <input
              type="tel"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              className="bz-input w-full"
              autoComplete="tel"
              maxLength={32}
              placeholder="+90 5XX XXX XX XX"
              inputMode="tel"
              enterKeyHint="next"
            />
          </Field>
          <Field
            label={isTr ? "Göreviniz" : "Your role"}
            hint={isTr ? "İsteğe bağlı. Örn. işletme müdürü" : "Optional. E.g. operations manager"}
          >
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

        <div className="flex justify-end pt-1">
          <button type="submit" disabled={saving} className="bz-btn-primary disabled:opacity-50">
            {saving ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Check size={14} strokeWidth={2} />
            )}
            {isTr ? "Kaydet" : "Save"}
          </button>
        </div>
      </form>

      <div className="bz-card p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="pn-card-title">{isTr ? "Panel dili" : "Panel language"}</h3>
          <p className="mt-1 text-[13px] leading-[1.5] text-pn-muted">
            {isTr
              ? "Bu ayar yalnız sizin panelinizin dilini değiştirir. Müşteri yorum sayfası ayrıdır."
              : "This only changes the language of your panel. The customer review page is not affected."}
          </p>
        </div>
        <Field label={isTr ? "Dil" : "Language"}>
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
        </Field>
      </div>
    </div>
  );
}

export default BusinessProfileSettings;
