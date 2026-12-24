"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertBanner, Field, Modal } from "@/components/ui";
import { SkBox } from "@/components/ui/skeletons/PageSkeleton";
import type { Locale } from "@/lib/translations";
import { SettingsCard } from "../SettingsCard";

interface BusinessAccountSecuritySettingsProps {
  locale?: Locale;
}

interface SessionRow {
  id: string;
  isCurrent: boolean;
  userAgent: string | null;
  ipAddress: string | null;
  lastSeenAt: string;
  createdAt: string;
}

interface SessionsResponse {
  currentTokenHash: string;
  sessions: SessionRow[];
}

/**
 * §38.51 — User-Agent → friendly label parser. Tasarım Kaynağı:
 * page-account.jsx "3 cihaz · macOS, iOS, Chrome" özet pattern. Pragmatik
 * heuristic — UA-Parser-JS gibi bir lib eklenmedi (CLAUDE.md §7).
 */
function parseUserAgentLabel(ua: string | null, isTr = true): { device: string; browser: string } {
  if (!ua) return { device: isTr ? 'Bilinmeyen cihaz' : 'Unknown device', browser: '' };
  // OS
  let device = 'Web';
  if (/iPhone|iPad/i.test(ua)) device = 'iOS';
  else if (/Android/i.test(ua)) device = 'Android';
  else if (/Mac OS|Macintosh/i.test(ua)) device = 'macOS';
  else if (/Windows/i.test(ua)) device = 'Windows';
  else if (/Linux/i.test(ua)) device = 'Linux';
  // Browser (Chrome before Safari — iOS Safari has both)
  let browser = 'Web';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Firefox/i.test(ua)) browser = 'Firefox';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Safari/i.test(ua)) browser = 'Safari';
  return { device, browser };
}

function relativeTime(iso: string, isTr: boolean): string {
  const now = Date.now();
  const ms = now - new Date(iso).getTime();
  const min = Math.floor(ms / 60000);
  if (min < 1) return isTr ? 'şimdi' : 'just now';
  if (min < 60) return isTr ? `${min} dk önce` : `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return isTr ? `${hr} sa önce` : `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 30) return isTr ? `${day} gün önce` : `${day}d ago`;
  const month = Math.floor(day / 30);
  return isTr ? `${month} ay önce` : `${month}mo ago`;
}

/** Hesabım → Güvenlik: the password and the devices the account is signed in on. */
export function BusinessAccountSecuritySettings({ locale = "tr" }: BusinessAccountSecuritySettingsProps) {
  const isTr = locale === "tr";

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwFieldErrors, setPwFieldErrors] = useState<{ current?: string; next?: string; again?: string }>({});
  const currentRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLInputElement>(null);
  const againRef = useRef<HTMLInputElement>(null);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);

  // §38.51 — Sessions state
  const [sessionsModalOpen, setSessionsModalOpen] = useState(false);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [sessionsSummary, setSessionsSummary] = useState<{ count: number; devices: string[] } | null>(null);
  const [revoking, setRevoking] = useState<string | 'others' | null>(null);

  useEffect(() => {
    if (!pwSuccess) return;
    const t = setTimeout(() => setPwSuccess(null), 4000);
    return () => clearTimeout(t);
  }, [pwSuccess]);

  // §38.51 — Initial summary fetch (badge için "X cihaz · macOS, iOS").
  const loadSessionsSummary = useCallback(async () => {
    try {
      const res = await fetch("/api/account/sessions");
      if (!res.ok) return;
      const data = (await res.json()) as SessionsResponse;
      const devices = Array.from(
        new Set(data.sessions.map((s) => parseUserAgentLabel(s.userAgent, isTr).device)),
      ).slice(0, 3);
      setSessionsSummary({ count: data.sessions.length, devices });
      setSessions(data.sessions);
    } catch {
      // Silent fail — summary opsiyonel görsel
    }
  }, [isTr]);

  useEffect(() => {
    loadSessionsSummary();
  }, [loadSessionsSummary]);

  const openSessionsModal = async () => {
    setSessionsModalOpen(true);
    setSessionsLoading(true);
    setSessionsError(null);
    try {
      const res = await fetch("/api/account/sessions");
      if (!res.ok) {
        setSessionsError(isTr ? "Oturumlar yüklenemedi." : "Could not load sessions.");
        return;
      }
      const data = (await res.json()) as SessionsResponse;
      setSessions(data.sessions);
    } catch {
      setSessionsError(isTr ? "Bağlantı hatası." : "Connection error.");
    } finally {
      setSessionsLoading(false);
    }
  };

  const revokeSession = async (id: string) => {
    setRevoking(id);
    setSessionsError(null);
    try {
      const res = await fetch(`/api/account/sessions/${id}`, { method: "DELETE" });
      if (!res.ok) {
        setSessionsError(isTr ? "Oturum sonlandırılamadı." : "Could not revoke session.");
        return;
      }
      const next = sessions.filter((s) => s.id !== id);
      setSessions(next);
      const devices = Array.from(
        new Set(next.map((s) => parseUserAgentLabel(s.userAgent, isTr).device)),
      ).slice(0, 3);
      setSessionsSummary({ count: next.length, devices });
    } catch {
      setSessionsError(isTr ? "Bağlantı hatası." : "Connection error.");
    } finally {
      setRevoking(null);
    }
  };

  const revokeOthers = async () => {
    setRevoking('others');
    setSessionsError(null);
    try {
      const res = await fetch(`/api/account/sessions/revoke-others`, { method: "POST" });
      if (!res.ok) {
        setSessionsError(isTr ? "Diğer oturumlar sonlandırılamadı." : "Could not revoke others.");
        return;
      }
      // Reload — sadece current kalır
      const refresh = await fetch("/api/account/sessions");
      if (refresh.ok) {
        const data = (await refresh.json()) as SessionsResponse;
        setSessions(data.sessions);
        const devices = Array.from(
          new Set(data.sessions.map((s) => parseUserAgentLabel(s.userAgent, isTr).device)),
        ).slice(0, 3);
        setSessionsSummary({ count: data.sessions.length, devices });
      }
    } catch {
      setSessionsError(isTr ? "Bağlantı hatası." : "Connection error.");
    } finally {
      setRevoking(null);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);
    const missing = {
      current: currentPassword ? undefined : isTr ? "Şimdiki şifrenizi yazın." : "Enter your current password.",
      next: newPassword.length >= 8 ? undefined : isTr ? "En az 8 karakter yazın." : "Enter at least 8 characters.",
      again: newPassword === confirmPassword ? undefined : isTr ? "İki şifre aynı değil." : "The passwords do not match.",
    };
    setPwFieldErrors(missing);
    const first = missing.current ? currentRef : missing.next ? nextRef : missing.again ? againRef : null;
    if (first) {
      first.current?.focus();
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPwError(data.error || (isTr ? "Şifre değiştirilemedi." : "Could not change password."));
      } else {
        // The API revokes EVERY UserSession on a password change (§37.2.A) —
        // including the one this tab is using. Leaving the owner on the page
        // meant every later request 401'd with no explanation, so the app
        // looked broken right after a successful password change. Say what is
        // about to happen, then send them to login (same pattern as the
        // account-deletion flow).
        setPwSuccess(
          isTr
            ? "Şifreniz değişti. Giriş sayfasına yönlendiriliyorsunuz."
            : "Your password was changed. Taking you to the sign-in page.",
        );
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        window.setTimeout(() => {
          window.location.href = `/${locale}/auth/login`;
        }, 2500);
        return;
      }
    } catch {
      setPwError(isTr ? "Bağlantı hatası." : "Connection error.");
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <>
      <SettingsCard
        title={isTr ? "Şifre" : "Password"}
        description={
          isTr
            ? "Değiştirdiğinizde bütün cihazlarda yeniden giriş yapılır."
            : "Changing it signs you out on every device."
        }
      >
        <form onSubmit={handlePasswordSubmit} noValidate className="max-w-[420px] space-y-5">
          <Field label={isTr ? "Şimdiki şifre" : "Current password"} error={pwFieldErrors.current}>
            <input
              ref={currentRef}
              type="password"
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                setPwFieldErrors((prev) => ({ ...prev, current: undefined }));
              }}
              className="bz-input w-full"
              autoComplete="current-password"
              enterKeyHint="next"
            />
          </Field>
          <Field
            label={isTr ? "Yeni şifre" : "New password"}
            hint={isTr ? "En az 8 karakter." : "At least 8 characters."}
            error={pwFieldErrors.next}
          >
            <input
              ref={nextRef}
              type="password"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                setPwFieldErrors((prev) => ({ ...prev, next: undefined }));
              }}
              className="bz-input w-full"
              autoComplete="new-password"
              enterKeyHint="next"
            />
          </Field>
          <Field label={isTr ? "Yeni şifre, bir kez daha" : "New password, once more"} error={pwFieldErrors.again}>
            <input
              ref={againRef}
              type="password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setPwFieldErrors((prev) => ({ ...prev, again: undefined }));
              }}
              className="bz-input w-full"
              autoComplete="new-password"
              enterKeyHint="done"
            />
          </Field>
          <button type="submit" disabled={pwSaving} aria-busy={pwSaving || undefined} className="bz-btn">
            {isTr ? "Şifreyi değiştir" : "Change password"}
          </button>
          <p role="status" className={
              pwError
                ? "text-[14px] leading-[1.5] text-pn-negative"
                : pwSuccess
                  ? "text-[14px] leading-[1.5] text-pn-positive"
                  : "sr-only"
            }>
            {pwError ?? pwSuccess ?? ""}
          </p>
        </form>
      </SettingsCard>

      <SettingsCard
        title={isTr ? "Açık oturumlar" : "Active sessions"}
        description={
          sessionsSummary && sessionsSummary.count > 0
            ? isTr
              ? `${sessionsSummary.count} oturum: ${sessionsSummary.devices.join(", ")}`
              : `${sessionsSummary.count} ${sessionsSummary.count === 1 ? "session" : "sessions"}: ${sessionsSummary.devices.join(", ")}`
            : isTr
              ? "Hesabınızın açık olduğu cihazlar."
              : "The devices your account is signed in on."
        }
      >
        <button type="button" onClick={openSessionsModal} className="bz-btn">
          {isTr ? "Oturumları gör" : "View sessions"}
        </button>
      </SettingsCard>

      {sessionsModalOpen && (
        <Modal
          title={isTr ? "Açık oturumlar" : "Active sessions"}
          onClose={() => setSessionsModalOpen(false)}
          size={560}
          footer={
            !sessionsLoading && sessions.some((s) => !s.isCurrent) ? (
              <button
                type="button"
                onClick={revokeOthers}
                disabled={revoking === "others"}
                aria-busy={revoking === "others" || undefined}
                className="bz-btn"
              >
                {isTr ? "Diğer cihazlardan çık" : "Sign out other devices"}
              </button>
            ) : undefined
          }
        >
          {sessionsError && (
            <div className="mb-3">
              <AlertBanner kind="danger" onDismiss={() => setSessionsError(null)}>
                {sessionsError}
              </AlertBanner>
            </div>
          )}

          {sessionsLoading ? (
            // Placeholder rows shaped like the session list below.
            <div role="status" aria-busy="true" className="divide-y divide-pn-line">
              <span className="sr-only">{isTr ? "Oturumlar yükleniyor" : "Loading sessions"}</span>
              {[0, 1].map((i) => (
                <div key={i} className="space-y-2 py-4">
                  <SkBox className="h-4 w-40 max-w-full" />
                  <SkBox className="h-3.5 w-28" />
                </div>
              ))}
            </div>
          ) : sessions.length === 0 ? (
            <p className="py-6 text-[14px] text-pn-muted">{isTr ? "Açık oturum yok." : "No active sessions."}</p>
          ) : (
            <ul className="pn-list">
              {sessions.map((s) => {
                const ua = parseUserAgentLabel(s.userAgent, isTr);
                return (
                  <li key={s.id} className="flex items-center justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <p className="text-[15px] font-medium leading-[1.35] text-pn-ink">
                        {[ua.device, ua.browser].filter(Boolean).join(", ")}
                      </p>
                      <p className="mt-0.5 break-words text-[13px] leading-[1.45] tabular-nums text-pn-muted">
                        {s.isCurrent ? (isTr ? "Bu cihaz" : "This device") : relativeTime(s.lastSeenAt, isTr)}
                        {s.ipAddress ? `, IP ${s.ipAddress}` : ""}
                      </p>
                    </div>
                    {!s.isCurrent && (
                      <button
                        type="button"
                        onClick={() => revokeSession(s.id)}
                        disabled={revoking === s.id}
                        aria-busy={revoking === s.id || undefined}
                        aria-label={
                          isTr ? `${ua.device}, ${ua.browser} oturumunu kapat` : `Sign out ${ua.device}, ${ua.browser}`
                        }
                        className="inline-flex min-h-[44px] shrink-0 items-center text-[14px] text-pn-negative underline underline-offset-4 disabled:opacity-50"
                      >
                        {isTr ? "Kapat" : "Sign out"}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Modal>
      )}
    </>
  );
}

export default BusinessAccountSecuritySettings;
