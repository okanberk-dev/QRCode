"use client";

import { useRef, useState } from "react";
import type { Locale } from "@/lib/translations";
import { AlertBanner, Field, Modal } from "@/components/ui";
import { SettingsCard } from "@/components/dashboard/settings/SettingsCard";
import { resolveDisplayTimeZone } from "@/lib/timezone";

// Account deletion (30-day grace, §38.193): POST /api/account/delete after the
// owner typed the account e-mail; once planned, the same card shows the date
// and offers to cancel (the link in the e-mail does the same).

export interface AccountDangerZoneProps {
  locale?: Locale;
  /** From /api/user/profile GET. ISO-string when scheduled, null otherwise. */
  scheduledDeletionAt: string | null;
  /** Account email — surfaces in the confirm prompt + audit card. */
  accountEmail: string;
}

function formatDaysRemaining(scheduledAt: Date, now: Date = new Date()): number {
  const ms = scheduledAt.getTime() - now.getTime();
  if (ms <= 0) return 0;
  return Math.ceil(ms / (24 * 60 * 60 * 1000));
}

export function AccountDangerZone({
  locale = "tr",
  scheduledDeletionAt,
  accountEmail,
}: AccountDangerZoneProps) {
  const isTr = locale === "tr";
  const [scheduled, setScheduled] = useState<string | null>(scheduledDeletionAt);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState<string | null>(null);
  const typedRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "danger"; text: string } | null>(null);

  async function handleSchedule() {
    if (busy) return;
    if (typed.trim().toLowerCase() !== accountEmail.toLowerCase()) {
      setTypedError(isTr ? "Adres aynı değil." : "The address does not match.");
      typedRef.current?.focus();
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/account/delete", { method: "POST" });
      if (res.ok) {
        const body = (await res.json()) as { scheduledFor: string; daysRemaining: number };
        setOpen(false);
        setScheduled(body.scheduledFor);
        setNotice({
          kind: "success",
          text: isTr
            ? "Hesap silme planlandı. Bir e-posta gönderdik, 30 gün içinde vazgeçebilirsiniz."
            : "Account deletion is planned. We sent you an email, you can cancel within 30 days.",
        });
        // CLAUDE.md §37.2.A — every session was revoked server-side. The
        // current cookie will start returning 401 on the next request,
        // forcing a re-login. Give the owner a beat to read the notice
        // before kicking them out.
        window.setTimeout(() => {
          window.location.href = `/${locale}/auth/login`;
        }, 4000);
      } else {
        const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
        setNotice({
          kind: "danger",
          text:
            body.message ||
            body.error ||
            (isTr ? "Hesap silme planlanamadı." : "Could not schedule account deletion."),
        });
      }
    } catch {
      setNotice({
        kind: "danger",
        text: isTr ? "Bağlantı kurulamadı. Yeniden deneyin." : "No connection. Try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/account/delete/cancel", { method: "POST" });
      if (res.ok) {
        setScheduled(null);
        setNotice({
          kind: "success",
          text: isTr
            ? "Silme iptal edildi, hesabınız açık."
            : "The deletion was cancelled, your account stays open.",
        });
      } else {
        setNotice({
          kind: "danger",
          text: isTr ? "İptal edilemedi. Yeniden deneyin." : "Could not cancel. Try again.",
        });
      }
    } catch {
      setNotice({
        kind: "danger",
        text: isTr ? "Bağlantı kurulamadı. Yeniden deneyin." : "No connection. Try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  const close = () => {
    setOpen(false);
    setTyped("");
    setTypedError(null);
  };
  const failed = notice?.kind === "danger" ? <AlertBanner kind="danger">{notice.text}</AlertBanner> : null;
  const date = scheduled
    ? new Date(scheduled).toLocaleDateString(isTr ? "tr-TR" : "en-US", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: resolveDisplayTimeZone(),
      })
    : "";
  const days = scheduled ? formatDaysRemaining(new Date(scheduled)) : 0;

  return (
    <>
      {!open && failed}
      {notice?.kind === "success" && (
        <AlertBanner kind="success" onDismiss={() => setNotice(null)}>
          {notice.text}
        </AlertBanner>
      )}

      <SettingsCard
        title={isTr ? "Hesabı sil" : "Delete account"}
        description={
          scheduled
            ? isTr
              ? `Hesabınız ${date} tarihinde silinecek, ${days} gün kaldı.`
              : `Your account will be deleted on ${date}, ${days} ${days === 1 ? "day" : "days"} left.`
            : isTr
              ? "Bütün işletmeleriniz ve kayıtları 30 gün sonra silinir. O zamana kadar vazgeçebilirsiniz."
              : "All your businesses and their records are deleted after 30 days. You can cancel until then."
        }
      >
        {scheduled ? (
          <button type="button" onClick={() => void handleCancel()} disabled={busy} aria-busy={busy || undefined} className="bz-btn-primary">
            {isTr ? "Silmeyi iptal et" : "Cancel deletion"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setNotice(null);
              setOpen(true);
            }}
            className="bz-btn bz-btn-danger"
          >
            {isTr ? "Hesabı sil" : "Delete account"}
          </button>
        )}
      </SettingsCard>

      {open && (
        <Modal
          title={isTr ? "Hesabı sil" : "Delete account"}
          onClose={close}
          size={520}
          footer={
            <>
              <button type="button" onClick={close} className="bz-btn">
                {isTr ? "Vazgeç" : "Cancel"}
              </button>
              <button
                type="button"
                onClick={() => void handleSchedule()}
                disabled={busy}
                aria-busy={busy || undefined}
                className="bz-btn bz-btn-danger"
              >
                {isTr ? "Hesabı sil" : "Delete account"}
              </button>
            </>
          }
        >
          <div className="space-y-4 text-[14px] leading-[1.5]">
            {failed}
            <p className="text-pn-ink">
              {isTr
                ? "İşletmeler, yorumlar, QR kodları, personelin mesai kayıtları, abonelik ve oturum geçmişi silinir."
                : "Businesses, reviews, QR codes, staff hours, subscription and session history are deleted."}
            </p>
            <p className="text-pn-muted">
              {isTr
                ? "Saklamanız gerekenleri önce “KVKK ve yasal” bölümünden indirin. Mali kayıtlar yasa gereği adınız olmadan 10 yıl tutulur."
                : "Download what you have to keep under “KVKK & legal” first. By law, financial records are kept for 10 years without your name."}
            </p>
            <Field
              label={isTr ? "Onaylamak için hesap e-postanızı yazın" : "Type your account email to confirm"}
              hint={accountEmail}
              error={typedError ?? undefined}
            >
              <input
                ref={typedRef}
                className="bz-input w-full"
                type="email"
                inputMode="email"
                value={typed}
                onChange={(e) => {
                  setTyped(e.target.value);
                  setTypedError(null);
                }}
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
              />
            </Field>
          </div>
        </Modal>
      )}
    </>
  );
}
