"use client";

import { useEffect, useRef, useState } from "react";
import { AlertBanner } from "@/components/ui";
import BrandIdentityCard from "@/components/dashboard/BrandIdentityCard";
import { compressImage } from "@/lib/client-image";
import { SettingsCard } from "../SettingsCard";

interface BusinessBrandSettingsProps {
  restaurantId: string;
  restaurantName: string;
  isTr?: boolean;
}

const COPY = {
  tr: {
    loadFailed: "Kapak görseli yüklenemedi.",
    imageOnly: "Yalnız görsel dosyası yükleyebilirsiniz.",
    tooLarge: "Görsel en fazla 5 MB olabilir.",
    uploadFailed: "Görsel yüklenemedi. Yeniden deneyin.",
    saveFailed: "Kapak görseli kaydedilemedi.",
    removeFailed: "Kapak görseli kaldırılamadı.",
    coverUpdated: "Kapak görseli değişti.",
    coverRemoved: "Kapak görseli kaldırıldı.",
    coverTitle: "Kapak görseli",
    coverDesc: "Geniş bir fotoğraf (16:9), en fazla 5 MB. Seçtiğiniz an kaydedilir.",
    coverAlt: "Kapak görseliniz",
    working: "Yükleniyor",
    changeCover: "Değiştir",
    uploadCover: "Kapak yükle",
    removeCover: "Kaldır",
  },
  en: {
    loadFailed: "The cover image could not be loaded.",
    imageOnly: "Only image files can be uploaded.",
    tooLarge: "The image can be at most 5 MB.",
    uploadFailed: "The image could not be uploaded. Try again.",
    saveFailed: "The cover image could not be saved.",
    removeFailed: "The cover image could not be removed.",
    coverUpdated: "Cover image changed.",
    coverRemoved: "Cover image removed.",
    coverTitle: "Cover image",
    coverDesc: "A wide photo (16:9), at most 5 MB. Saved as soon as you pick it.",
    coverAlt: "Your cover image",
    working: "Uploading",
    changeCover: "Change",
    uploadCover: "Upload cover",
    removeCover: "Remove",
  },
};

/** API error bodies carry internal codes (`upload_failed`, `save_failed`…);
 *  show those as the localized fallback, pass human messages through. */
function humanError(raw: unknown, fallback: string): string {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  return /^[a-z0-9_]+$/.test(raw.trim()) ? fallback : raw;
}

/**
 * Settings → Marka: `BrandIdentityCard` (logo, colours, font, slogan; one save
 * bar) and the cover image, which saves itself as soon as it is picked.
 */
export function BusinessBrandSettings({
  restaurantId,
  restaurantName,
  isTr = true,
}: BusinessBrandSettingsProps) {
  const t = isTr ? COPY.tr : COPY.en;
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [cover, setCover] = useState<string | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [savingCover, setSavingCover] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [coverSuccess, setCoverSuccess] = useState<string | null>(null);


  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/settings/brand?restaurantId=${restaurantId}`);
        if (!res.ok) throw new Error("load_failed");
        const data = await res.json();
        if (cancelled) return;
        setCover(data.coverImageUrl ?? null);
      } catch {
        if (!cancelled) {
          setCoverError(t.loadFailed);
        }
      }
    };
    load();
    return () => {
      cancelled = true;
    };
    // `t` only feeds the error copy — no refetch on a language change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurantId]);

  const handleCoverUpload = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setCoverError(t.imageOnly);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setCoverError(t.tooLarge);
      return;
    }
    setCoverError(null);
    setCoverSuccess(null);
    setUploadingCover(true);
    try {
      const compressed = await compressImage(file, { maxDim: 1600, quality: 0.85 });
      const fd = new FormData();
      fd.append("file", compressed);
      fd.append("kind", "cover");
      const res = await fetch(`/api/restaurants/${restaurantId}/menu/upload`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(humanError(data.error, t.uploadFailed));
      // Persist immediately — kapak görseli için tek-tıkla flow.
      setSavingCover(true);
      const saveRes = await fetch("/api/settings/brand", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restaurantId, coverImageUrl: data.url }),
      });
      const saved = await saveRes.json().catch(() => ({}));
      if (!saveRes.ok) throw new Error(humanError(saved.error, t.saveFailed));
      setCover(saved.coverImageUrl ?? data.url);
      setCoverSuccess(t.coverUpdated);
    } catch (err) {
      setCoverError(humanError((err as Error).message, t.uploadFailed));
    } finally {
      setUploadingCover(false);
      setSavingCover(false);
    }
  };

  const handleRemoveCover = async () => {
    setCoverError(null);
    setCoverSuccess(null);
    setSavingCover(true);
    try {
      const res = await fetch("/api/settings/brand", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restaurantId, coverImageUrl: null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(humanError(data.error, t.removeFailed));
      setCover(null);
      setCoverSuccess(t.coverRemoved);
    } catch (err) {
      setCoverError(humanError((err as Error).message, t.removeFailed));
    } finally {
      setSavingCover(false);
    }
  };

  const working = uploadingCover || savingCover;

  return (
    <div className="space-y-3">
      <BrandIdentityCard restaurantId={restaurantId} restaurantName={restaurantName} isTr={isTr} />

      <SettingsCard title={t.coverTitle} description={t.coverDesc}>
        {coverError && (
          <div className="mb-4">
            <AlertBanner kind="danger" onDismiss={() => setCoverError(null)}>
              {coverError}
            </AlertBanner>
          </div>
        )}
        {cover && (
          // A data URL picked by the owner, not a remote asset.
          <img
            src={cover}
            alt={t.coverAlt}
            className={`mb-4 aspect-[16/9] w-full max-w-[420px] rounded-[16px] object-cover ${working ? "opacity-50" : ""}`}
          />
        )}
        <input
          ref={coverInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleCoverUpload(file);
            e.target.value = "";
          }}
        />
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <button
            type="button"
            onClick={() => coverInputRef.current?.click()}
            disabled={working}
            aria-busy={working || undefined}
            className="bz-btn"
          >
            {uploadingCover ? t.working : cover ? t.changeCover : t.uploadCover}
          </button>
          {cover && (
            <button
              type="button"
              onClick={() => void handleRemoveCover()}
              disabled={working}
              className="inline-flex min-h-[44px] items-center text-[14px] text-pn-ink underline underline-offset-4"
            >
              {t.removeCover}
            </button>
          )}
          <p role="status" className="text-[14px] text-pn-positive">
            {coverSuccess ?? ""}
          </p>
        </div>
      </SettingsCard>
    </div>
  );
}

export default BusinessBrandSettings;
