"use client";

import { useEffect, useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";
import {
  AlertBanner,
  Avatar,
  Field,
  Modal,
  PulseMenu,
  PulseMenuDivider,
  PulseMenuItem,
  PulseSelect,
  useConfirmDialog,
} from "@/components/ui";
import { SkBox } from "@/components/ui/skeletons/PageSkeleton";
import { SettingsCard } from "../SettingsCard";
import { useCurrentRole } from "@/hooks/useCurrentRole";

interface TeamRow {
  id: string;
  email: string;
  name: string | null;
  role: "owner" | "manager" | "staff" | "viewer";
  status: "invited" | "active" | "revoked";
  locations: string[] | null;
  lastSeenAt: string | null;
  lastInvitedAt: string | null;
  createdAt: string;
}

interface RestaurantOption {
  id: string;
  name: string;
}

interface BusinessUsersRolesSettingsProps {
  /** Workspace user'ın sahip olduğu restoranlar — locations multi-select için. */
  restaurants: RestaurantOption[];
  /** Owner'ın gösterimi için (read-only ilk satır). */
  ownerEmail: string;
  ownerName: string | null;
  locale?: "tr" | "en";
}

const VALID_ROLES = ["manager", "staff", "viewer"] as const;
const ROLE_LABELS: Record<"tr" | "en", Record<TeamRow["role"], string>> = {
  tr: { owner: "Sahip", manager: "Yönetici", staff: "Personel", viewer: "Görüntüleyici" },
  en: { owner: "Owner", manager: "Manager", staff: "Staff", viewer: "Viewer" },
};
const STATUS_LABELS: Record<"tr" | "en", Record<TeamRow["status"], string>> = {
  tr: { invited: "Davet edildi, henüz katılmadı", active: "Aktif", revoked: "Davet iptal edildi" },
  en: { invited: "Invited, not joined yet", active: "Active", revoked: "Invite revoked" },
};
function formatRelative(iso: string | null, locale: "tr" | "en"): string {
  if (!iso) return "—";
  const isTr = locale !== "en";
  const diff = Date.now() - new Date(iso).getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return isTr ? "az önce" : "just now";
  const min = Math.floor(sec / 60);
  if (min < 60) return isTr ? `${min} dk önce` : `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return isTr ? `${hr} sa önce` : `${hr}h ago`;
  const day = Math.floor(hr / 24);
  return isTr ? `${day} gün önce` : `${day}d ago`;
}

/** Seen in the last five minutes = online now. */
const ONLINE_THRESHOLD_MS = 5 * 60 * 1000;
function isOnlineByLastSeen(iso: string | null): boolean {
  if (!iso) return false;
  return Date.now() - new Date(iso).getTime() < ONLINE_THRESHOLD_MS;
}

/**
 * /api/team* answer with machine codes ("validation_error", "forbidden",
 * "invalid_locations"…) and a few Turkish-only sentences. Showing `data.error`
 * verbatim put raw codes in the banner and Turkish text on the English page.
 */
function describeTeamError(data: unknown, copy: TeamCopy, fallback: string): string {
  const body = (data && typeof data === "object" ? data : {}) as { error?: unknown; code?: unknown };
  const raw = typeof body.error === "string" ? body.error : null;
  const code =
    typeof body.code === "string" ? body.code : raw && /^[a-z_]+$/.test(raw) ? raw : null;
  if (code && copy.errors[code]) return copy.errors[code];
  if (raw && !/^[a-z_]+$/.test(raw) && copy === COPY.tr) return raw;
  return fallback;
}

/**
 * Hesabım → Ekip ve roller: who works in this workspace, as what, and for which
 * businesses. Only the account owner may invite and edit (the API refuses the
 * others too); a resend is possible once an hour (server rule).
 */
export function BusinessUsersRolesSettings({
  restaurants,
  ownerEmail,
  ownerName,
  locale = "tr",
}: BusinessUsersRolesSettingsProps) {
  const t = locale === "en" ? COPY.en : COPY.tr;
  const roleLabels = ROLE_LABELS[locale];
  const statusLabels = STATUS_LABELS[locale];
  const [members, setMembers] = useState<TeamRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [confirmEl, askConfirm] = useConfirmDialog();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);

  // Yalnız restaurant_owner davet/edit yapabilir (backend `/api/team`
  // POST `actor.role !== 'restaurant_owner'` → 403). team_member workspace'in
  // ekip yönetimi UI'ına direkt URL ile gelirse list görür ama write
  // butonları gizli — defansif UI gate (UX kötü 403 alert'i yerine).
  const currentRole = useCurrentRole();
  const canManageTeam = currentRole.role === "restaurant_owner";

  // Invite modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const [inviteRole, setInviteRole] = useState<typeof VALID_ROLES[number]>("manager");
  const [inviteLocations, setInviteLocations] = useState<string[]>([]);
  const [inviting, setInviting] = useState(false);

  // Edit modal
  const [editOpen, setEditOpen] = useState<TeamRow | null>(null);
  const [editRole, setEditRole] = useState<typeof VALID_ROLES[number]>("manager");
  const [editLocations, setEditLocations] = useState<string[]>([]);
  const [editSaving, setEditSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/team");
      if (!res.ok) throw new Error("load_failed");
      const data = await res.json();
      // §38.210 — Response shape drift fix. Backend `/api/team` GET
      // canonical Buaze API paterniyle `{ data: [...members] }` döndürür
      // (`/api/admin/customers` paralelinde). Eski kod sadece `data.members`
      // arıyordu — undefined → boş array → owner header'da "3 kişi" görüyor
      // (AccountSettingsClient 3-shape defansif paterni §38.37) ama tablo
      // boş kalıyordu. Şimdi AccountSettingsClient ile parity — canonical
      // `data.data` öncelikli + legacy `data.members` + raw array fallback.
      const rawMembers =
        Array.isArray(data?.data) ? data.data
        : Array.isArray(data?.members) ? data.members
        : Array.isArray(data) ? data
        : [];
      const rows: TeamRow[] = rawMembers.map(
        (m: Partial<TeamRow> & { locations?: string[] | null }): TeamRow => ({
          id: String(m.id),
          email: String(m.email),
          name: m.name ?? null,
          role: (m.role as TeamRow["role"]) ?? "manager",
          status: (m.status as TeamRow["status"]) ?? "invited",
          locations: Array.isArray(m.locations) ? m.locations : null,
          lastSeenAt: m.lastSeenAt ?? null,
          lastInvitedAt: m.lastInvitedAt ?? null,
          createdAt: m.createdAt ?? new Date().toISOString(),
        }),
      );
      setMembers(rows);
    } catch (err) {
      // "load_failed" is an internal marker — never show it raw.
      setError(err instanceof Error && err.message !== "load_failed" ? err.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // Mount-only fetch; `load` closes over `t` just for error copy.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleInvite = async () => {
    if (inviting) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail.trim())) {
      setEmailError(t.emailRequired);
      emailRef.current?.focus();
      return;
    }
    setInviting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: inviteEmail.trim().toLowerCase(),
          role: inviteRole,
          locations: inviteLocations.length > 0 ? inviteLocations : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(describeTeamError(data, t, t.inviteFailed));
      setSuccess(t.inviteSent(inviteEmail.trim()));
      setInviteOpen(false);
      setInviteEmail("");
      setInviteRole("manager");
      setInviteLocations([]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.genericError);
    } finally {
      setInviting(false);
    }
  };

  const openEdit = (m: TeamRow) => {
    setEditOpen(m);
    setEditRole(VALID_ROLES.includes(m.role as typeof VALID_ROLES[number])
      ? (m.role as typeof VALID_ROLES[number])
      : "manager");
    setEditLocations(m.locations ?? []);
  };

  const handleSaveEdit = async () => {
    if (!editOpen || editSaving) return;
    setEditSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/team/${editOpen.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: editRole,
          locations: editLocations,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(describeTeamError(data, t, t.updateFailed));
      }
      setSuccess(t.updated(editOpen.email));
      setEditOpen(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.genericError);
    } finally {
      setEditSaving(false);
    }
  };

  const handleResend = (m: TeamRow) => {
    askConfirm({
      title: t.resendTitle,
      body: t.resendBody(m.email),
      confirmLabel: t.resendConfirm,
      onConfirm: async () => {
        setResendingId(m.id);
        try {
          const res = await fetch(`/api/team/${m.id}/resend-invite`, { method: "POST" });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            if (res.status === 429 && data.retryAfterSeconds) {
              const min = Math.ceil(data.retryAfterSeconds / 60);
              throw new Error(t.tooSoon(min));
            }
            throw new Error(describeTeamError(data, t, t.resendFailed));
          }
          setSuccess(t.resent(m.email));
          await load();
        } catch (err) {
          setError(err instanceof Error ? err.message : t.genericError);
        } finally {
          setResendingId(null);
        }
      },
    });
  };

  const handleRemove = (m: TeamRow) => {
    askConfirm({
      title: t.removeTitle,
      body: t.removeBody(m.email),
      confirmLabel: t.removeConfirm,
      variant: "danger",
      onConfirm: async () => {
        setBusyId(m.id);
        try {
          const res = await fetch(`/api/team/${m.id}`, { method: "DELETE" });
          if (!res.ok) throw new Error(t.removeFailed);
          setMembers((prev) => prev.filter((x) => x.id !== m.id));
          setSuccess(t.removed(m.email));
        } catch (err) {
          setError(err instanceof Error ? err.message : t.genericError);
        } finally {
          setBusyId(null);
        }
      },
    });
  };

  const openInvite = () => {
    setError(null);
    setEmailError(null);
    setInviteOpen(true);
  };
  const closeInvite = () => {
    setInviteOpen(false);
    setError(null);
  };
  const closeEdit = () => {
    setEditOpen(null);
    setError(null);
  };

  const places = (m: TeamRow): string => {
    const ids = m.locations ?? [];
    if (ids.length === 0) return t.allLocations;
    if (ids.length === 1) return restaurants.find((r) => r.id === ids[0])?.name ?? t.someLocations(1);
    return t.someLocations(ids.length);
  };

  const locationPicker = (selected: string[], onChange: (next: string[]) => void) =>
    restaurants.length < 2 ? null : (
      <fieldset>
        <legend className="text-[14px] font-medium text-pn-ink">{t.locationAccess}</legend>
        <p className="mt-1 text-[13px] leading-[1.45] text-pn-muted">{t.locationHint}</p>
        <div className="mt-1 max-h-[232px] overflow-y-auto">
          {restaurants.map((r) => (
            <label key={r.id} className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[14px] text-pn-ink">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-[var(--color-pn-ink)]"
                checked={selected.includes(r.id)}
                onChange={(e) =>
                  onChange(e.target.checked ? [...new Set([...selected, r.id])] : selected.filter((x) => x !== r.id))
                }
              />
              <span className="min-w-0">{r.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );

  const rolePicker = (value: typeof VALID_ROLES[number], onChange: (next: typeof VALID_ROLES[number]) => void) => (
    <Field label={t.role} hint={t.roleHints[value]}>
      <PulseSelect
        value={value}
        onChange={(next) => onChange(next as typeof VALID_ROLES[number])}
        options={VALID_ROLES.map((r) => ({ value: r, label: roleLabels[r] }))}
        ariaLabel={t.role}
        className="w-full"
      />
    </Field>
  );

  const dialogError = error && (inviteOpen || editOpen) ? <AlertBanner kind="danger">{error}</AlertBanner> : null;

  return (
    <>
      {confirmEl}
      {error && !dialogError && (
        <AlertBanner kind="danger" onDismiss={() => setError(null)}>
          {error}
        </AlertBanner>
      )}
      {success && (
        <AlertBanner kind="success" onDismiss={() => setSuccess(null)}>
          {success}
        </AlertBanner>
      )}

      <SettingsCard>
        <ul className="pn-list -my-3">
          <li className="flex items-center gap-3 py-3.5">
            <Avatar size={40} name={ownerName || ownerEmail} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-medium leading-[1.35] text-pn-ink">{ownerName || ownerEmail}</p>
              <p className="mt-0.5 truncate text-[13px] leading-[1.45] text-pn-muted">
                {roleLabels.owner}, {t.allLocations}
              </p>
            </div>
          </li>
          {loading ? (
            <li className="flex items-center gap-3 py-3.5" aria-busy="true" aria-label={t.loading}>
              <SkBox className="h-10 w-10 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <SkBox className="h-4 w-36" />
                <SkBox className="h-3.5 w-48 max-w-full" />
              </div>
            </li>
          ) : (
            members.map((m) => {
              const busy = busyId === m.id || resendingId === m.id;
              return (
                <li key={m.id} className="flex items-center gap-3 py-3.5" aria-busy={busy || undefined}>
                  <Avatar size={40} name={m.name || m.email} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium leading-[1.35] text-pn-ink">{m.name || m.email}</p>
                    <p className="mt-0.5 text-[13px] leading-[1.45] text-pn-muted">
                      {roleLabels[m.role]}, {places(m)}
                      {m.status === "active" && m.lastSeenAt && (
                        <span className="max-sm:hidden">
                          , {isOnlineByLastSeen(m.lastSeenAt) ? t.online : t.lastSeen(formatRelative(m.lastSeenAt, locale))}
                        </span>
                      )}
                    </p>
                    {m.status !== "active" && (
                      <p className={`text-[13px] leading-[1.45] ${m.status === "invited" ? "text-pn-warn" : "text-pn-muted"}`}>
                        {statusLabels[m.status]}
                      </p>
                    )}
                  </div>
                  {canManageTeam && (
                    <PulseMenu
                      trigger={
                        <button type="button" className="pn-quiet-btn shrink-0" disabled={busy} aria-label={t.more(m.name || m.email)}>
                          <MoreHorizontal size={18} aria-hidden="true" />
                        </button>
                      }
                    >
                      <PulseMenuItem onSelect={() => openEdit(m)}>{t.edit}</PulseMenuItem>
                      {m.status !== "active" && <PulseMenuItem onSelect={() => handleResend(m)}>{t.resend}</PulseMenuItem>}
                      <PulseMenuDivider />
                      <PulseMenuItem danger onSelect={() => handleRemove(m)}>
                        {t.removeAction}
                      </PulseMenuItem>
                    </PulseMenu>
                  )}
                </li>
              );
            })
          )}
        </ul>
        {canManageTeam && (
          <button type="button" onClick={openInvite} className="bz-btn-primary mt-6">
            {t.invite}
          </button>
        )}
      </SettingsCard>

      {inviteOpen && (
        <Modal
          title={t.inviteTitle}
          onClose={closeInvite}
          size={520}
          closeGuard={() => inviteEmail.trim() !== ""}
          footer={
            <>
              <button type="button" onClick={closeInvite} className="bz-btn">
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleInvite()}
                disabled={inviting}
                aria-busy={inviting || undefined}
                className="bz-btn-primary"
              >
                {t.sendInvite}
              </button>
            </>
          }
        >
          <div className="space-y-5">
            {dialogError}
            <Field label={t.email} hint={t.emailHint} error={emailError ?? undefined}>
              <input
                ref={emailRef}
                className="bz-input w-full"
                type="email"
                value={inviteEmail}
                onChange={(e) => {
                  setInviteEmail(e.target.value);
                  setEmailError(null);
                }}
                autoComplete="off"
                inputMode="email"
                enterKeyHint="next"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
              />
            </Field>
            {rolePicker(inviteRole, setInviteRole)}
            {locationPicker(inviteLocations, setInviteLocations)}
          </div>
        </Modal>
      )}

      {editOpen && (
        <Modal
          title={editOpen.name || editOpen.email}
          onClose={closeEdit}
          size={520}
          footer={
            <>
              <button type="button" onClick={closeEdit} className="bz-btn">
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleSaveEdit()}
                disabled={editSaving}
                aria-busy={editSaving || undefined}
                className="bz-btn-primary"
              >
                {t.save}
              </button>
            </>
          }
        >
          <div className="space-y-5">
            {dialogError}
            {editOpen.name && <p className="break-words text-[14px] text-pn-muted">{editOpen.email}</p>}
            {rolePicker(editRole, setEditRole)}
            {locationPicker(editLocations, setEditLocations)}
          </div>
        </Modal>
      )}
    </>
  );
}

const COPY = {
  tr: {
    loadFailed: "Ekip listesi yüklenemedi.",
    emailRequired: "Geçerli bir e-posta yazın.",
    inviteFailed: "Davet gönderilemedi.",
    inviteSent: (email: string) => `Davet ${email} adresine gönderildi.`,
    genericError: "Bir hata oluştu.",
    updateFailed: "Güncellenemedi.",
    updated: (email: string) => `${email} güncellendi.`,
    resendTitle: "Davet yeniden gönderilsin mi?",
    resendBody: (email: string) =>
      `${email} adresine yeni bir bağlantı gider. Bir saat içinde tekrar gönderilemez.`,
    resendConfirm: "Gönder",
    tooSoon: (min: number) => `Çok erken, ${min} dk sonra tekrar deneyin.`,
    resendFailed: "Davet yenilenemedi.",
    resent: (email: string) => `${email} adresine yeni davet gönderildi.`,
    removeTitle: "Ekipten çıkarılsın mı?",
    removeBody: (email: string) => `${email} artık bu panele giremez.`,
    removeConfirm: "Çıkar",
    removeFailed: "Üye kaldırılamadı.",
    removed: (email: string) => `${email} ekipten çıkarıldı.`,
    invite: "Üye davet et",
    online: "şu an açık",
    more: (name: string) => `${name}: diğer işlemler`,
    resend: "Daveti yeniden gönder",
    removeAction: "Ekipten çıkar",
    emailHint: "Davet bağlantısı bu adrese gider.",
    roleHints: {
      manager: "Yanıtlar, düzenler, sadakat kartını ve mesai takibini yönetir.",
      staff: "Yanıtlar, düzenler ve kasada damga verir. Mesai takibini görmez.",
      viewer: "Yalnız görür, hiçbir şeyi değiştiremez.",
    } as Record<string, string>,
    loading: "Yükleniyor",
    allLocations: "tüm işletmeler",
    someLocations: (n: number) => `${n} işletme`,
    lastSeen: (rel: string) => `son görülme ${rel}`,
    edit: "Düzenle",
    inviteTitle: "Üye davet et",
    email: "E-posta",
    role: "Rol",
    locationAccess: "Hangi işletmeler?",
    locationHint: "Hiçbirini seçmezseniz hepsini görür.",
    cancel: "Vazgeç",
    sendInvite: "Daveti gönder",
    save: "Kaydet",
    errors: {
      validation_error: "Geçerli bir e-posta adresi girin.",
      invalid_json: "İstek okunamadı. Lütfen tekrar deneyin.",
      invalid_role: "Geçersiz rol seçimi.",
      invalid_locations: "Seçilen işletmeler bulunamadı.",
      invalid_status: "Bu üyenin durumu değiştirilemez.",
      already_active: "Bu kişi zaten ekibinizde aktif.",
      cooldown: "Bu adrese son 1 saat içinde davet gönderildi.",
      rate_limited: "Çok fazla davet gönderildi. Lütfen daha sonra tekrar deneyin.",
      forbidden: "Bu işlem için yetkiniz yok. Ekibi yalnızca hesap sahibi yönetebilir.",
      unauthorized: "Oturumunuz sona ermiş. Lütfen tekrar giriş yapın.",
      not_found: "Üye bulunamadı.",
    } as Record<string, string>,
  },
  en: {
    loadFailed: "Could not load the team list.",
    emailRequired: "Enter a valid email.",
    inviteFailed: "Could not send the invite.",
    inviteSent: (email: string) => `Invite sent to ${email}.`,
    genericError: "Something went wrong.",
    updateFailed: "Could not update.",
    updated: (email: string) => `${email} updated.`,
    resendTitle: "Resend invite?",
    resendBody: (email: string) =>
      `A new invite link is sent to ${email}. You can't resend again within 1 hour.`,
    resendConfirm: "Send",
    tooSoon: (min: number) => `Too soon, try again in ${min} min.`,
    resendFailed: "Could not resend the invite.",
    resent: (email: string) => `New invite sent to ${email}.`,
    removeTitle: "Remove member?",
    removeBody: (email: string) => `${email} will no longer have access to this workspace.`,
    removeConfirm: "Remove",
    removeFailed: "Could not remove the member.",
    removed: (email: string) => `${email} removed.`,
    invite: "Invite member",
    online: "online now",
    more: (name: string) => `${name}: more actions`,
    resend: "Send the invite again",
    removeAction: "Remove from team",
    emailHint: "The invite link goes to this address.",
    roleHints: {
      manager: "Replies, edits, and runs the loyalty card and staff hours.",
      staff: "Replies, edits and gives stamps at the till. Does not see staff hours.",
      viewer: "Can only look, changes nothing.",
    } as Record<string, string>,
    loading: "Loading",
    allLocations: "all businesses",
    someLocations: (n: number) => (n === 1 ? "1 business" : `${n} businesses`),
    lastSeen: (rel: string) => `last seen ${rel}`,
    edit: "Edit",
    inviteTitle: "Invite member",
    email: "Email",
    role: "Role",
    locationAccess: "Which businesses?",
    locationHint: "Pick none and they see all of them.",
    cancel: "Cancel",
    sendInvite: "Send invite",
    save: "Save",
    errors: {
      validation_error: "Enter a valid email address.",
      invalid_json: "The request could not be read. Please try again.",
      invalid_role: "Invalid role.",
      invalid_locations: "The selected businesses could not be found.",
      invalid_status: "This member's status can't be changed.",
      already_active: "This person is already an active member of your team.",
      cooldown: "An invite was sent to this address within the last hour.",
      rate_limited: "Too many invites sent. Please try again later.",
      forbidden: "You don't have permission for this. Only the account owner can manage the team.",
      unauthorized: "Your session has expired. Please sign in again.",
      not_found: "Member not found.",
    } as Record<string, string>,
  },
};

type TeamCopy = (typeof COPY)["tr"] | (typeof COPY)["en"];

export default BusinessUsersRolesSettings;
