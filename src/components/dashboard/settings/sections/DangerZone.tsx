"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { AlertBanner, Field, Modal } from "@/components/ui";
import { SettingsCard } from "../SettingsCard";

interface RestaurantData {
  id: string;
  name: string;
}

interface DangerZoneProps {
  restaurant: RestaurantData;
  locale?: "tr" | "en";
}

/**
 * Permanent business deletion (DELETE endpoint, type-the-name confirmation).
 *
 * Rendered under the active/disabled switch in "Durum ve silme". The old
 * one-way "İşletmeyi devre dışı bırak" card here was removed: the switch
 * above does the same and can also turn the business back on.
 */
export function DangerZone({ restaurant, locale = "tr" }: DangerZoneProps) {
  const router = useRouter();
  const t = locale === "en" ? COPY.en : COPY.tr;
  const [error, setError] = useState<string | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmName, setDeleteConfirmName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const handleDelete = async () => {
    if (deleteBusy) return;
    if (deleteConfirmName.trim() !== restaurant.name) {
      setNameError(t.nameMismatch);
      nameRef.current?.focus();
      return;
    }
    setDeleteBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/restaurants/${restaurant.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || t.deleteFailed);
      }
      // Liste sayfasına yönlendir.
      router.push(`/${locale}/dashboard/restaurants`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.genericError);
      setDeleteBusy(false);
    }
  };

  const close = () => {
    setDeleteOpen(false);
    setDeleteConfirmName("");
    setNameError(null);
    setError(null);
  };

  return (
    <>
      <SettingsCard title={t.deleteTitle} description={t.deleteBody}>
        <button type="button" onClick={() => setDeleteOpen(true)} className="bz-btn bz-btn-danger">
          {t.deleteCta}
        </button>
      </SettingsCard>

      {deleteOpen && (
        <Modal
          title={t.deleteTitle}
          onClose={close}
          size={520}
          footer={
            <>
              <button type="button" onClick={close} className="bz-btn">
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={deleteBusy}
                aria-busy={deleteBusy || undefined}
                className="bz-btn bz-btn-danger"
              >
                {deleteBusy ? t.deleting : t.deleteConfirm}
              </button>
            </>
          }
        >
          <div className="space-y-4">
            {error && <AlertBanner kind="danger">{error}</AlertBanner>}
            <p className="text-[14px] leading-[1.5] text-pn-ink">{t.deleteWarning}</p>
            <p className="text-[14px] leading-[1.5] text-pn-muted">{t.deleteHours}</p>
            <Field label={t.nameLabel} hint={restaurant.name} error={nameError ?? undefined}>
              <input
                ref={nameRef}
                className="bz-input w-full"
                type="text"
                value={deleteConfirmName}
                onChange={(e) => {
                  setDeleteConfirmName(e.target.value);
                  setNameError(null);
                }}
                autoComplete="off"
              />
            </Field>
          </div>
        </Modal>
      )}
    </>
  );
}

const COPY = {
  tr: {
    genericError: "Bir hata oluştu.",
    nameMismatch: "Ad aynı değil. İşletme adını yukarıdaki gibi yazın.",
    deleteFailed: "Silinemedi.",
    deleteTitle: "İşletmeyi sil",
    deleteBody: "Yorumlar, menü, QR kodları, mesai kayıtları ve ayarlar kalıcı olarak silinir.",
    deleteCta: "İşletmeyi sil",
    deleteWarning: "Bu işlem geri alınamaz. İşletmenin bütün kayıtları silinir.",
    deleteHours:
      "Mesai takibini kullandıysanız önce kayıtları indirin: Mesai takibi sayfasından tablo olarak ya da Hesabım, “KVKK ve yasal” bölümünden. İş hukukundan doğan talepler için bu kayıtlar yıllarca gerekebilir.",
    nameLabel: "Onaylamak için işletme adını yazın",
    cancel: "Vazgeç",
    deleteConfirm: "Kalıcı olarak sil",
    deleting: "Siliniyor",
  },
  en: {
    genericError: "Something went wrong.",
    nameMismatch: "The name does not match. Type it as shown above.",
    deleteFailed: "Could not delete.",
    deleteTitle: "Delete business",
    deleteBody: "Reviews, menu, QR codes, staff hours and settings are deleted permanently.",
    deleteCta: "Delete business",
    deleteWarning: "This cannot be undone. Every record of this business is deleted.",
    deleteHours:
      "If you have used staff hours, download the records first: as a table on the Staff hours page, or under Account, “KVKK & legal”. You may need them for years because of employment claims.",
    nameLabel: "Type the business name to confirm",
    cancel: "Cancel",
    deleteConfirm: "Delete permanently",
    deleting: "Deleting",
  },
};

export default DangerZone;
