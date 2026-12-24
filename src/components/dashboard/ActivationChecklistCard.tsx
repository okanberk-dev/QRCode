"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Check, Loader2, X } from "lucide-react";
import type { ActivationResult, ActivationStep } from "@/lib/activation";

// Owner dashboard kurulum kontrol listesi (CLAUDE.md §19.5 + §23.7 Phase 11.29).
// 5 step: profile / google_link / qr_downloaded / qr_printed_shared / first_feedback.
// Mount'ta GET /api/restaurants/[id]/activation, manual aksiyonlar PATCH ile.

interface ActivationChecklistCardProps {
  restaurantId: string;
  locale: "tr" | "en";
  /**
   * Server-side computed activation result. When supplied, the component
   * skips its initial fetch + loading skeleton — eliminates the "double
   * skeleton" flash where Next.js segment loading.tsx finishes and then
   * this client component's own `loading=true` state shows another
   * skeleton (CLAUDE.md §40.10).
   */
  initialResult?: ActivationResult;
}

const STEP_LABEL: Record<ActivationStep, { tr: string; en: string }> = {
  profile: { tr: "İşletme profilinizi tamamlayın", en: "Complete your business profile" },
  google_link: { tr: "Google yorum bağlantınızı ekleyin", en: "Add your Google review link" },
  qr_downloaded: { tr: "İlk QR kodunuzu indirin", en: "Download your first QR code" },
  qr_printed_shared: { tr: "QR kartınızı yazdırın veya paylaşın", en: "Print or share your QR card" },
  first_feedback: { tr: "İlk puanı alın", en: "Get your first rating" },
};

/** What the button of a step says: the thing it opens. */
const STEP_ACTION: Record<ActivationStep, { tr: string; en: string }> = {
  profile: { tr: "Bilgileri aç", en: "Open details" },
  google_link: { tr: "Bağlantı ekle", en: "Add link" },
  qr_downloaded: { tr: "QR kodunu aç", en: "Open QR code" },
  qr_printed_shared: { tr: "Yazdır", en: "Print" },
  first_feedback: { tr: "Yorumları aç", en: "Open reviews" },
};

// Every link carries this card's business (?restaurantId) so a step never
// opens another business than the one the checklist is about.
function ctaHref(step: ActivationStep, restaurantId: string, locale: string): string {
  const scope = `restaurantId=${encodeURIComponent(restaurantId)}`;
  switch (step) {
    case "profile":
      return `/${locale}/dashboard/restaurants/${restaurantId}/settings?section=general`;
    case "google_link":
      // Straight to the Google link page for this business (not the overview).
      return `/${locale}/dashboard/platforms/google?${scope}`;
    case "qr_downloaded":
      return `/${locale}/dashboard/qr?${scope}`;
    case "qr_printed_shared":
      // Opens the print kit (table cards, stickers); printing from it marks
      // the step done. "Bunu yaptım" stays for owners who shared the QR another way.
      return `/${locale}/dashboard/qr?${scope}&kit=1`;
    case "first_feedback":
      return `/${locale}/dashboard/feedbacks?${scope}`;
  }
}

export default function ActivationChecklistCard({
  restaurantId,
  locale,
  initialResult,
}: ActivationChecklistCardProps) {
  const isTr = locale === "tr";
  // Server hydration: parent server-component pre-computed activation; skip
  // own loading skeleton (CLAUDE.md §40.10 anti-double-skeleton pattern).
  const [result, setResult] = useState<ActivationResult | null>(
    initialResult ?? null,
  );
  const [loading, setLoading] = useState(initialResult === undefined);
  const [busy, setBusy] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/restaurants/${restaurantId}/activation`);
      if (!res.ok) throw new Error("load failed");
      const data = (await res.json()) as ActivationResult;
      setResult(data);
    } catch {
      setError(
        isTr ? "Kurulum durumu yüklenemedi." : "Failed to load setup state.",
      );
    } finally {
      setLoading(false);
    }
  }, [restaurantId, isTr]);

  useEffect(() => {
    // Only fetch when server didn't pre-hydrate. Patch actions still call
    // load() to refresh after mutations.
    if (initialResult === undefined) {
      load();
    }
  }, [load, initialResult]);

  const performAction = async (action: string) => {
    if (busy) return;
    setBusy(action);
    setError(null);
    try {
      const res = await fetch(`/api/restaurants/${restaurantId}/activation`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error("action failed");
      const data = (await res.json()) as ActivationResult;
      setResult(data);
    } catch {
      setError(isTr ? "İşlem başarısız." : "Action failed.");
    } finally {
      setBusy(null);
    }
  };

  // Loading state: the size of the loaded card. Rarely shown, the dashboard
  // passes a server-computed `initialResult`.
  if (loading && !result) {
    return (
      <div className="bz-card p-5 sm:p-6" aria-busy="true" aria-live="polite" role="status">
        <span className="sr-only">{isTr ? "Kurulum yükleniyor" : "Loading setup"}</span>
        <div className="bz-skeleton h-[20px] w-48 max-w-full rounded" />
        <div className="bz-skeleton mt-2 h-[13px] w-32 rounded" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="mt-4 flex items-center justify-between gap-4">
            <div className="bz-skeleton h-[14px] w-1/2 rounded" />
            <div className="bz-skeleton h-[38px] w-28 rounded-full" />
          </div>
        ))}
      </div>
    );
  }

  if (!result) {
    return error ? <div className="bz-card p-5 text-[14px] text-pn-negative">{error}</div> : null;
  }

  // Dismissed by the owner (they can still finish the steps from the pages).
  if (result.dismissedAt) return null;

  const button = "bz-btn bz-btn-sm min-h-[44px] shrink-0 sm:min-h-[38px]";
  const close = (
    <button
      type="button"
      onClick={() => performAction("dismiss")}
      disabled={busy !== null}
      className="pn-quiet-btn -my-2 -mr-3"
      aria-label={isTr ? "Kurulum kartını kapat" : "Dismiss setup card"}
    >
      <X size={17} aria-hidden="true" />
    </button>
  );

  if (result.isComplete) {
    return (
      <section className="bz-card flex items-center gap-4 px-5 py-4 sm:px-6" role="status">
        <p className="min-w-0 flex-1 text-[15px] leading-snug text-pn-ink">
          <span className="block font-medium">{isTr ? "Kurulum tamamlandı" : "Setup is done"}</span>
          <span className="block text-pn-muted">
            {isTr ? "Bundan sonrası müşterilerinizde." : "The rest is up to your customers."}
          </span>
        </p>
        {close}
      </section>
    );
  }

  const open = result.steps.filter((s) => !s.done);
  const doneCount = result.steps.length - open.length;
  const visible = showDone ? result.steps : open;

  const actions = (step: ActivationStep) => (
    <div className="flex shrink-0 items-center gap-2">
      <Link href={ctaHref(step, restaurantId, locale)} className={button}>
        {isTr ? STEP_ACTION[step].tr : STEP_ACTION[step].en}
      </Link>
      {/* Shared another way (a photo, a printer elsewhere): said by hand. */}
      {step === "qr_printed_shared" && (
        <button type="button" onClick={() => performAction("mark_qr_printed")} disabled={busy !== null} className={button}>
          {busy === "mark_qr_printed" && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
          {isTr ? "Bunu yaptım" : "I did this"}
        </button>
      )}
    </div>
  );

  const problem = error && (
    <p className="mt-3 text-[13px] text-pn-negative" role="alert">
      {error}
    </p>
  );

  // One step to go is one row, not a card with a heading.
  if (open.length === 1) {
    const only = open[0].step;
    return (
      <section className="bz-card px-5 py-4 sm:px-6" aria-label={isTr ? "Kurulum" : "Setup"}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <p className="min-w-0 flex-1 basis-[200px] text-[15px] leading-snug text-pn-ink">
            <span className="block font-medium">{isTr ? STEP_LABEL[only].tr : STEP_LABEL[only].en}</span>
            <span className="block text-[13px] text-pn-muted">{isTr ? "Kurulumda son adım" : "The last setup step"}</span>
          </p>
          {/* The close button stays in the corner when the buttons wrap below. */}
          <div className="order-2 sm:order-1">{actions(only)}</div>
          <div className="order-1 sm:order-2">{close}</div>
        </div>
        {problem}
      </section>
    );
  }

  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby="home-setup">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="home-setup" className="pn-card-title text-pn-ink">
            {isTr ? "Kurulumu tamamlayın" : "Finish the setup"}
          </h2>
          <p className="mt-0.5 text-[13px] text-pn-muted">
            {isTr
              ? `${result.totalCount} adımın ${result.completedCount} tanesi tamam`
              : `${result.completedCount} of ${result.totalCount} steps done`}
          </p>
        </div>
        {/* Only after a step is done: a new owner should see what is needed. */}
        {result.completedCount >= 1 && close}
      </header>

      <ul className="pn-list mt-1.5">
        {visible.map((s) => (
          <li key={s.step} className="flex min-h-[60px] flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
            <span className={`min-w-0 flex-1 basis-[130px] text-[15px] leading-snug ${s.done ? "text-pn-muted" : "text-pn-ink"}`}>
              {s.done && <Check size={16} className="mr-2 inline-block align-[-3px]" aria-hidden="true" />}
              {s.done && <span className="sr-only">{isTr ? "Tamamlandı: " : "Done: "}</span>}
              {isTr ? STEP_LABEL[s.step].tr : STEP_LABEL[s.step].en}
            </span>
            {!s.done && actions(s.step)}
          </li>
        ))}
      </ul>

      {doneCount > 0 && (
        <button
          type="button"
          onClick={() => setShowDone((v) => !v)}
          aria-expanded={showDone}
          className="-mb-3 inline-flex min-h-[44px] items-center text-[13px] text-pn-muted underline underline-offset-4 hover:text-pn-ink"
        >
          {showDone
            ? isTr
              ? "Tamamlananları gizle"
              : "Hide finished steps"
            : isTr
              ? "Tamamlananları göster"
              : "Show finished steps"}
        </button>
      )}

      {problem}
    </section>
  );
}
