"use client";

import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { AlertBanner } from "@/components/ui";
import { authPhoto } from "@/components/auth/auth-photo";
import {
  AuthLogo,
  AuthPhotoPanel,
  AuthSplit,
  AuthTitle,
  BUTTON_DARK,
  BUTTON_LINE,
  FIELD,
  LABEL,
  NOTE,
} from "@/components/auth/auth-ui";

/**
 * Team invitation, on the same layout as the sign-in pages:
 *
 *   overview → who invites, which businesses, which role, until when
 *   account  → name, phone, password (only when there is no account yet)
 *   success  → confirmation, then the dashboard
 *
 * An unusable link (invalid, expired, revoked, already accepted) shows what
 * to do instead.
 */

interface InviteInfo {
  ok: true;
  email: string;
  ownerName: string | null;
  role: string;
  roleLabel: string;
  roleLabelEn: string;
  restaurantNames: string[];
  allLocations: boolean;
  expiresAt: string;
  expired: boolean;
  hasAccount: boolean;
}

interface InviteError {
  ok: false;
  error: "invalid_token" | "expired" | "already_accepted" | "revoked";
}

type WizardStep = "overview" | "account" | "success";

const SUCCESS_REDIRECT_MS = 2500;
const SUCCESS_REDIRECT_MS_REDUCED = 500;

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function daysUntil(iso: string): number {
  if (!iso) return 0;
  const ms = new Date(iso).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
}

function firstNameOf(full: string): string {
  return full.trim().split(/\s+/)[0] ?? full;
}

function AcceptInviteInner() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const locale = params.locale === "en" ? "en" : "tr";
  const isTr = locale === "tr";
  const token = searchParams.get("token") ?? "";

  const [info, setInfo] = useState<InviteInfo | InviteError | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [crossTenant, setCrossTenant] = useState(false);

  const [step, setStep] = useState<WizardStep>("overview");
  // Cached redirect target from a successful POST — read by the Step 3 timer.
  const [redirectTo, setRedirectTo] = useState<string>(`/${locale}/dashboard`);

  // Step 2 form state (new account only).
  const [name, setName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!token) {
        if (!cancelled) {
          setInfo({ ok: false, error: "invalid_token" });
          setLoading(false);
        }
        return;
      }
      try {
        const res = await fetch(
          `/api/team/accept-invite?token=${encodeURIComponent(token)}`,
        );
        const data = await res.json();
        if (cancelled) return;
        setInfo(data);
      } catch {
        if (!cancelled) setInfo({ ok: false, error: "invalid_token" });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  // Step 3 success → auto-redirect to dashboard. The manual CTA below is
  // always present so users who don't want to wait can click through.
  useEffect(() => {
    if (step !== "success") return;
    const delay = prefersReducedMotion()
      ? SUCCESS_REDIRECT_MS_REDUCED
      : SUCCESS_REDIRECT_MS;
    const timer = window.setTimeout(() => {
      router.push(redirectTo);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [step, redirectTo, router]);

  const submit = async (payload: Record<string, unknown>) => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    setCrossTenant(false);
    try {
      const res = await fetch("/api/team/accept-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, locale, ...payload }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data?.error === "cross_tenant_active" || res.status === 409) {
          setCrossTenant(true);
          throw new Error(
            isTr
              ? "Bu e-posta başka bir Buaze işletmesinin ekibinde etkin. Önce o ekipten ayrılmanız gerekiyor."
              : "This email is already active on another Buaze workspace. Leave that team before accepting this invite.",
          );
        }
        const msg =
          data.error === "weak_password"
            ? isTr
              ? "Şifre en az 8 karakter olmalı, harf ve rakam içermeli."
              : "The password needs at least 8 characters with a letter and a digit."
            : data.error === "name_required"
              ? isTr
                ? "Adınızı ve soyadınızı yazın."
                : "Name is required."
              : data.error === "expired"
                ? isTr
                  ? "Davet bağlantısının süresi dolmuş."
                  : "The invite link has expired."
                : data.error === "rate_limited"
                  ? isTr
                    ? "Çok sayıda deneme yapıldı. Biraz sonra tekrar deneyin."
                    : "Too many attempts. Try again in a moment."
                  : isTr
                    ? "Davet kabul edilemedi."
                    : "Could not accept invite.";
        throw new Error(msg);
      }
      // Success → cache redirect target for the Step 3 timer.
      setRedirectTo(
        typeof data.redirectTo === "string"
          ? data.redirectTo
          : `/${locale}/dashboard`,
      );
      setStep("success");
    } catch (err) {
      setError(err instanceof Error ? err.message : isTr ? "Davet kabul edilemedi." : "Could not accept the invite.");
    } finally {
      setSubmitting(false);
    }
  };

  const inviteOk = info && info.ok ? info : null;

  // Display title for the business the invitee is joining. We don't have a
  // workspace name field, so the owner's name identifies the workspace and
  // the business names are listed below it.
  const workspaceTitle = useMemo(() => {
    if (!inviteOk) return "";
    if (inviteOk.ownerName) return inviteOk.ownerName;
    return isTr ? "Bir Buaze işletmesi" : "A Buaze workspace";
  }, [inviteOk, isTr]);

  const roleLabel = inviteOk
    ? isTr
      ? inviteOk.roleLabel
      : inviteOk.roleLabelEn
    : "";

  const daysLeft = inviteOk ? daysUntil(inviteOk.expiresAt) : 0;

  const advanceFromOverview = () => {
    if (!inviteOk) return;
    if (inviteOk.hasAccount) {
      // Existing account → no form needed, accept and roll to success.
      void submit({});
    } else {
      setStep("account");
    }
  };

  // Read aloud when a step replaces the one before it: the region stays on the
  // page, only its text changes.
  const stepNote =
    step === "account"
      ? isTr
        ? "Son adım: hesabınızı oluşturun."
        : "Last step: create your account."
      : step === "success"
        ? isTr
          ? "Ekibe katıldınız. Paneliniz açılıyor."
          : "You joined the team. Your panel is opening."
        : "";

  const frame = (children: ReactNode) => (
    <AuthSplit logo={<AuthLogo locale={locale} />} aside={<AuthPhotoPanel photo={authPhoto(locale)} />}>
      <p className="sr-only" role="status">
        {stepNote}
      </p>
      {children}
    </AuthSplit>
  );

  if (loading) {
    return frame(
      <p className="flex items-center gap-2.5 text-[16px] text-[#525252]" role="status">
        <Loader2 size={18} className="animate-spin" aria-hidden />
        {isTr ? "Davet açılıyor…" : "Opening the invitation…"}
      </p>,
    );
  }

  // ── The link cannot be used ───────────────────────────────────────────────
  if (info && !info.ok) {
    return frame(
      <>
        <AuthTitle
          title={isTr ? "Bu davet kullanılamıyor" : "This invitation cannot be used"}
          lead={
            info.error === "expired"
              ? isTr
                ? "Davet bağlantısının süresi dolmuş. İşletme sahibinden yeni bir davet isteyin."
                : "The invitation link has expired. Ask the business owner for a new one."
              : info.error === "already_accepted"
                ? isTr
                  ? "Bu davet daha önce kabul edilmiş. Hesabınızla giriş yapabilirsiniz."
                  : "This invitation was already accepted. You can sign in with your account."
                : info.error === "revoked"
                  ? isTr
                    ? "Bu davet iptal edilmiş. İşletme sahibiyle iletişime geçin."
                    : "This invitation was withdrawn. Contact the business owner."
                  : isTr
                    ? "Bağlantı geçerli değil. Davet e-postasındaki bağlantıya yeniden tıklayın."
                    : "The link is not valid. Click the link in the invitation e-mail again."
          }
        />
        <div className="mt-8 grid gap-3">
          <Link href={`/${locale}/auth/login`} className={BUTTON_DARK}>
            {isTr ? "Giriş yap" : "Sign in"}
          </Link>
          <Link href={`/${locale}`} className={BUTTON_LINE}>
            {isTr ? "Ana sayfaya dön" : "Back to home"}
          </Link>
        </div>
      </>,
    );
  }

  if (!inviteOk) return null;

  const places = inviteOk.restaurantNames;
  const details: { label: string; value: ReactNode }[] = [
    {
      label: isTr ? "İşletme" : "Business",
      value:
        places.length === 0
          ? isTr
            ? "Henüz eklenmiş bir işletme yok; sahibi eklediğinde erişiminiz açılır."
            : "No business has been added yet; you get access once the owner adds one."
          : inviteOk.allLocations
            ? isTr
              ? `Tüm işletmeler (${places.join(", ")})`
              : `All businesses (${places.join(", ")})`
            : places.join(", "),
    },
    { label: isTr ? "Rolünüz" : "Your role", value: roleLabel },
    { label: isTr ? "E-posta" : "E-mail", value: <span className="break-all">{inviteOk.email}</span> },
    {
      label: isTr ? "Davet süresi" : "Valid for",
      value:
        daysLeft > 0
          ? isTr
            ? `${daysLeft} gün`
            : `${daysLeft} day${daysLeft === 1 ? "" : "s"}`
          : isTr
            ? "Bugün son gün"
            : "Expires today",
    },
  ];

  const errorNote = error ? (
    <div className="mt-6">
      <AlertBanner
        kind={crossTenant ? "warn" : "danger"}
        onDismiss={() => {
          setError(null);
          setCrossTenant(false);
        }}
      >
        {error}
      </AlertBanner>
    </div>
  ) : null;

  if (step === "success") {
    return frame(
      <div>
        <AuthTitle
          title={
            isTr
              ? `Hoş geldiniz${name ? `, ${firstNameOf(name)}` : ""}`
              : `Welcome${name ? `, ${firstNameOf(name)}` : ""}`
          }
          lead={
            places.length === 0
              ? isTr
                ? `${workspaceTitle} ekibine katıldınız.`
                : `You joined the ${workspaceTitle} team.`
              : isTr
                ? `${places.join(", ")} için paneliniz açılıyor.`
                : `Opening your panel for ${places.join(", ")}.`
          }
        />
        <button type="button" onClick={() => router.push(redirectTo)} className={`${BUTTON_DARK} mt-8`}>
          {isTr ? "Panele git" : "Open the panel"}
        </button>
      </div>,
    );
  }

  if (step === "account") {
    return frame(
      <>
        <AuthTitle
          title={isTr ? "Hesabınızı oluşturun" : "Create your account"}
          lead={isTr ? "Formu gönderince doğrudan panele geçersiniz." : "Once you send this form you go straight to the panel."}
        />
        {errorNote}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit({ name, password, phoneNumber });
          }}
          className="mt-8 flex flex-col gap-5"
        >
          <p className={NOTE}>
            {isTr ? "Davet edilen adres: " : "Invited address: "}
            <strong className="break-all font-semibold text-[#0A0A0A]">{inviteOk.email}</strong>
          </p>
          {/* Password managers save the new password under this address. */}
          <input
            type="email"
            name="username"
            autoComplete="username"
            value={inviteOk.email}
            readOnly
            tabIndex={-1}
            aria-hidden="true"
            className="sr-only"
          />
          <div>
            <label htmlFor="acc-name" className={LABEL}>
              {isTr ? "Ad soyad" : "Full name"}
            </label>
            <input
              id="acc-name"
              type="text"
              required
              autoComplete="name"
              autoCapitalize="words"
              enterKeyHint="next"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={FIELD}
            />
          </div>
          <div>
            <label htmlFor="acc-phone" className={LABEL}>
              {isTr ? "Telefon (isteğe bağlı)" : "Phone (optional)"}
            </label>
            <input
              id="acc-phone"
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              enterKeyHint="next"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              className={FIELD}
            />
          </div>
          <div>
            <label htmlFor="acc-password" className={LABEL}>
              {isTr ? "Şifre" : "Password"}
            </label>
            <div className="relative">
              <input
                id="acc-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                autoComplete="new-password"
                enterKeyHint="send"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby="acc-password-hint"
                className={`${FIELD} pr-14`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full text-[#6B6B6B] transition-colors hover:text-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]"
                aria-label={
                  showPassword ? (isTr ? "Şifreyi gizle" : "Hide password") : isTr ? "Şifreyi göster" : "Show password"
                }
              >
                {showPassword ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
              </button>
            </div>
            <p id="acc-password-hint" className="mt-2 text-[14px] text-[#6B6B6B]">
              {isTr ? "En az 8 karakter, harf ve rakam" : "At least 8 characters with a letter and a digit"}
            </p>
          </div>
          <button type="submit" disabled={submitting} className={BUTTON_DARK}>
            {submitting ? <Loader2 size={18} className="animate-spin" aria-hidden /> : null}
            {isTr ? "Hesabı oluştur ve katıl" : "Create the account and join"}
          </button>
          <button type="button" onClick={() => setStep("overview")} disabled={submitting} className={BUTTON_LINE}>
            {isTr ? "Geri" : "Back"}
          </button>
        </form>
      </>,
    );
  }

  return frame(
    <>
      <AuthTitle
        title={isTr ? "Ekibe davet edildiniz" : "You are invited to a team"}
        lead={
          isTr
            ? `${workspaceTitle} sizi Buaze çalışma alanına davet ediyor.`
            : `${workspaceTitle} invites you to their Buaze workspace.`
        }
      />
      {errorNote}
      <dl className="mt-8 border-t border-[#0A0A0A]">
        {details.map((row) => (
          <div key={row.label} className="grid grid-cols-[130px_minmax(0,1fr)] gap-4 border-b border-[#E4E4E0] py-3.5 text-[16px] leading-[1.5]">
            <dt className="text-[#6B6B6B]">{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-8 grid gap-3">
        <button type="button" onClick={advanceFromOverview} disabled={submitting} className={BUTTON_DARK}>
          {submitting ? <Loader2 size={18} className="animate-spin" aria-hidden /> : null}
          {inviteOk.hasAccount ? (isTr ? "Daveti kabul et" : "Accept the invitation") : isTr ? "Devam et" : "Continue"}
        </button>
        <Link href={`/${locale}`} className={BUTTON_LINE}>
          {isTr ? "Vazgeç" : "Cancel"}
        </Link>
      </div>
    </>,
  );
}

export default function AcceptInvitePage() {
  const { locale } = useParams<{ locale: string }>();
  return (
    <Suspense
      fallback={
        <p className="min-h-dvh bg-white p-5 text-[16px] text-[#525252] sm:p-10" role="status">
          {locale === "en" ? "Loading…" : "Yükleniyor…"}
        </p>
      }
    >
      <AcceptInviteInner />
    </Suspense>
  );
}
