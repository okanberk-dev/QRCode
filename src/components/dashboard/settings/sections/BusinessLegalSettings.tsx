"use client";

import { useEffect, useState } from "react";
import type { Locale } from "@/lib/translations";
import { LEGAL_DOCUMENT_KEYS, LEGAL_DOCUMENT_LABELS } from "@/lib/legal/keys";
import { resolveDisplayTimeZone } from "@/lib/timezone";
import { SUPPORT_EMAIL } from "@/lib/company-constants";
import { SettingsCard } from "../SettingsCard";

interface BusinessLegalSettingsProps {
  locale?: Locale;
}

interface DocCard {
  key: string;
  label: string;
  href: string;
  effectiveAt: string | null;
}

/**
 * Owner panel — Yasal Metinler.
 *
 * Bu sayfa salt-okunur özet sunar: Buaze tarafından merkezi yönetilen
 * sözleşme ve onay metinlerinin işletmenin akışında kullanıldığını gösterir.
 * Belge düzenlemesi süperadminde (`/admin/legal-documents`).
 *
 * İşletme sahibi linklerden public sayfaya gidip metni doğrudan okuyabilir.
 */
export function BusinessLegalSettings({ locale = "tr" }: BusinessLegalSettingsProps) {
  const isTr = locale === "tr";
  const [docs, setDocs] = useState<DocCard[]>(() =>
    LEGAL_DOCUMENT_KEYS.map((key) => ({
      key,
      label: LEGAL_DOCUMENT_LABELS[key][locale],
      href: linkForKey(key, locale),
      effectiveAt: null,
    })),
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(`/api/legal-documents?locale=${locale}`);
        if (!res.ok) return;
        const body = await res.json();
        if (!alive) return;
        setDocs((prev) =>
          prev.map((d) => {
            const match = body.docs.find((x: { key: string }) => x.key === d.key);
            return match
              ? {
                  ...d,
                  effectiveAt: match.effectiveAt,
                }
              : d;
          }),
        );
      } catch {
        // public endpoint hatası — yine link kartları gösterilir
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [locale]);

  return (
    <>
      <DataExportCard locale={locale} />

      <SettingsCard
        title={isTr ? "Müşterinizin onayı" : "Your customers’ consent"}
      >
        <ul className="list-disc space-y-2 pl-5 text-[14px] leading-[1.5] text-pn-muted marker:text-pn-muted">
          <li>
            {isTr
              ? "Düşük puan formunu dolduran müşteri, aydınlatma metnini ve açık rızayı onaylamadan gönderemez."
              : "Customers who fill in the low rating form cannot send it without accepting the privacy notice and explicit consent."}
          </li>
          <li>
            {isTr
              ? "Bu formda kampanya izni istenmez. Bıraktığı e-postayı yalnız yanıt vermek için kullanın."
              : "The form does not ask for marketing consent. Use the email address only to reply."}
          </li>
          <li>
            {isTr
              ? "Onay, metnin sürümüyle birlikte kaydedilir. IP adresleri 90 gün sonra silinir."
              : "Each consent is saved with the version of the text. IP addresses are deleted after 90 days."}
          </li>
        </ul>
      </SettingsCard>

      <SettingsCard
        title={isTr ? "Metinler" : "Documents"}
        description={
          isTr
            ? "Buaze günceller, bütün işletmelerinizde aynı sürüm geçerlidir."
            : "Maintained by Buaze, the same version applies to all your businesses."
        }
      >
        <ul className="pn-list -my-2" aria-busy={loading || undefined}>
          {docs.map((d) => (
            <li key={d.key}>
              <a
                href={d.href}
                target="_blank"
                rel="noopener noreferrer"
                className="pn-list-row !min-h-[52px] justify-between !py-2 text-[15px]"
              >
                <span className="min-w-0">{d.label}</span>
                {d.effectiveAt && (
                  <span className="shrink-0 text-[13px] tabular-nums text-pn-muted">
                    {new Date(d.effectiveAt).toLocaleDateString(isTr ? "tr-TR" : "en-US", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      timeZone: resolveDisplayTimeZone(),
                    })}
                  </span>
                )}
                <span className="sr-only">{isTr ? "(yeni sekmede açılır)" : "(opens in a new tab)"}</span>
              </a>
            </li>
          ))}
        </ul>
      </SettingsCard>

      <p className="px-1 pt-1 text-[13px] leading-[1.5] text-pn-muted">
        {isTr ? "Düzeltme isteğiniz varsa " : "If something needs correcting, write to "}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="text-pn-ink underline underline-offset-4">
          {SUPPORT_EMAIL}
        </a>
        {isTr ? " adresine yazın." : "."}
      </p>
    </>
  );
}

/** KVKK data export: everything the account holds, as one file (once an hour). */
function DataExportCard({ locale }: { locale: Locale }) {
  const isTr = locale === "tr";
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // A plain <form method="POST"> would navigate the tab to the API response:
  // fine for the download, but the second click within an hour (rate limited)
  // left the owner on a raw JSON error page.
  const download = async () => {
    if (exporting) return;
    setExporting(true);
    setNotice(null);
    try {
      const res = await fetch("/api/account/export-data", { method: "POST" });
      if (!res.ok) {
        setNotice({
          ok: false,
          text:
            res.status === 429
              ? isTr
                ? "Verilerinizi saatte bir kez indirebilirsiniz."
                : "You can download your data once an hour."
              : isTr
                ? "İndirilemedi. Yeniden deneyin."
                : "The download failed. Try again.",
        });
        return;
      }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const fileName = /filename="([^"]+)"/.exec(disposition)?.[1] ?? "buaze-veri.json";
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(href), 1000);
      setNotice({
        ok: true,
        text: isTr ? "İndirildi. Bilgi e-postası da gönderildi." : "Downloaded. We also sent you an email about it.",
      });
    } catch {
      setNotice({ ok: false, text: isTr ? "Bağlantı kurulamadı. Yeniden deneyin." : "No connection. Try again." });
    } finally {
      setExporting(false);
    }
  };

  return (
    <SettingsCard
      title={isTr ? "Verileriniz" : "Your data"}
      description={
        isTr
          ? "İşletmeleriniz, yorumlar ve mesai kayıtları tek dosyada iner."
          : "Your businesses, reviews and staff hours, in one file."
      }
    >
      <button type="button" onClick={() => void download()} disabled={exporting} aria-busy={exporting || undefined} className="bz-btn">
        {exporting ? (isTr ? "Hazırlanıyor" : "Preparing") : isTr ? "Verilerimi indir" : "Export my data"}
      </button>
      <p role="status" className={`text-[14px] leading-[1.5] ${notice ? "mt-3" : ""} ${notice?.ok ? "text-pn-positive" : "text-pn-negative"}`}>
        {notice?.text ?? ""}
      </p>
    </SettingsCard>
  );
}

function linkForKey(key: string, locale: Locale): string {
  switch (key) {
    case "kvkk-aydinlatma":
      return `/${locale}/kvkk`;
    case "acik-riza":
      return `/${locale}/acik-riza`;
    case "gizlilik-politikasi":
      return locale === "tr" ? "/tr/gizlilik" : "/en/privacy";
    case "kullanim-sartlari":
      return `/${locale}/terms`;
    case "cerez-politikasi":
      return `/${locale}/cookie`;
    case "ticari-ileti":
      return `/${locale}/ticari-ileti`;
    case "kullanim-sozlesmesi":
      return `/${locale}/kullanim-sozlesmesi`;
    case "mesafeli-hizmet-sozlesmesi":
      return `/${locale}/mesafeli-hizmet-sozlesmesi`;
    case "iade-iptal-politikasi":
      return `/${locale}/iade-iptal-politikasi`;
    case "veri-isleyici-sozlesmesi":
      return `/${locale}/veri-isleyici-sozlesmesi`;
    case "kabul-edilebilir-kullanim":
      return `/${locale}/kabul-edilebilir-kullanim`;
    case "icerik-moderasyon":
      return `/${locale}/icerik-moderasyon`;
    case "veri-ihlali-mudahale":
      return `/${locale}/veri-ihlali-mudahale`;
    default:
      // Loyalty / customer account texts live at /{locale}/{key} (§60, §61).
      return `/${locale}/${key}`;
  }
}

export default BusinessLegalSettings;
