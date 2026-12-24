"use client";

import { useEffect, useState } from "react";
import { EmptyState, PulseSelect } from "@/components/ui";
import { SkBox } from "@/components/ui/skeletons/PageSkeleton";
import type { Locale } from "@/lib/translations";
import PlanLockedNotice from "@/components/dashboard/plan/PlanLockedNotice";
import ModuleTrialNote from "@/components/dashboard/plan/ModuleTrialNote";
import { SettingsCard } from "../SettingsCard";

type Tone = "warm" | "formal" | "apologetic";

interface RestaurantOption {
  id: string;
  name: string;
}

interface RestaurantSettings {
  pulseAiEnabled: boolean;
  enableAiDraft: boolean;
  googleAiEnabled: boolean;
  aiDraftTone: Tone;
  loaded: boolean;
  saving: boolean;
  error?: string | null;
  /** Initial GET failed — controls stay disabled so a toggle can't PATCH
   *  over settings we never saw. */
  loadError?: boolean;
}

interface BusinessPulseAiSettingsProps {
  restaurants: RestaurantOption[];
  locale?: Locale;
}

const TONE_OPTIONS: Array<{ value: Tone; labelTr: string; labelEn: string; descTr: string; descEn: string }> = [
  {
    value: "warm",
    labelTr: "Samimi",
    labelEn: "Warm",
    descTr: "İçten ve profesyonel, somut bir çözüm söyler.",
    descEn: "Sincere and professional, offers a concrete fix.",
  },
  {
    value: "formal",
    labelTr: "Resmi",
    labelEn: "Formal",
    descTr: "Kurumsal dil ve “Sayın” hitabı.",
    descEn: "Corporate wording and formal address.",
  },
  {
    value: "apologetic",
    labelTr: "Özür dileyen",
    labelEn: "Apologetic",
    descTr: "Önce özür diler, sonra telafi önerir.",
    descEn: "Apologises first, then offers to make it right.",
  },
];

const FALLBACK_SETTINGS: RestaurantSettings = {
  pulseAiEnabled: true,
  enableAiDraft: false,
  googleAiEnabled: true,
  aiDraftTone: "warm",
  loaded: true,
  saving: false,
};

/** ai-settings API returns snake codes; map them to owner-readable copy. */
function describeAiSettingsError(code: unknown, isTr: boolean): string {
  switch (code) {
    case "pulse_ai_disabled_by_admin":
      return isTr
        ? "Pulse AI bu işletmede kapalı."
        : "Pulse AI is off for this business.";
    case "not_found":
      return isTr ? "İşletme bulunamadı." : "Business not found.";
    case "invalid_tone":
      return isTr ? "Geçersiz ton seçimi." : "Invalid tone.";
    default:
      return isTr
        ? "Değişiklik kaydedilemedi. Lütfen tekrar deneyin."
        : "Couldn't save the change. Please try again.";
  }
}

async function fetchSettings(id: string): Promise<RestaurantSettings> {
  try {
    const res = await fetch(`/api/restaurants/${id}/ai-settings`);
    if (!res.ok) return { ...FALLBACK_SETTINGS, loadError: true };
    const data = await res.json();
    return {
      pulseAiEnabled: Boolean(data.pulseAiEnabled ?? true),
      enableAiDraft: Boolean(data.enableAiDraft),
      googleAiEnabled: Boolean(data.googleAiEnabled ?? true),
      aiDraftTone: (data.aiDraftTone as Tone) ?? "warm",
      loaded: true,
      saving: false,
    };
  } catch {
    return { ...FALLBACK_SETTINGS, loadError: true };
  }
}

/** Default tone of reply drafts, per business (CLAUDE.md §15). Saved on change. */
export function BusinessPulseAiSettings({ restaurants, locale = "tr" }: BusinessPulseAiSettingsProps) {
  const isTr = locale !== "en";
  const [settings, setSettings] = useState<Record<string, RestaurantSettings>>({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        restaurants.map(async (r) => [r.id, await fetchSettings(r.id)] as const),
      );
      if (!cancelled) setSettings(Object.fromEntries(entries));
    })();
    return () => {
      cancelled = true;
    };
  }, [restaurants]);

  const retryLoad = async (id: string) => {
    setSettings((s) => ({ ...s, [id]: { ...(s[id] ?? FALLBACK_SETTINGS), loaded: false } }));
    const next = await fetchSettings(id);
    setSettings((s) => ({ ...s, [id]: next }));
  };

  const update = async (id: string, patch: Partial<Pick<RestaurantSettings, "enableAiDraft" | "googleAiEnabled" | "aiDraftTone">>) => {
    const previous = settings[id] ?? FALLBACK_SETTINGS;
    // Optimistic; reverted to `previous` if the PATCH fails so the switch
    // never shows a state the server didn't accept.
    setSettings((s) => ({ ...s, [id]: { ...previous, ...patch, saving: true, error: null } }));
    const revert = (message: string) =>
      setSettings((s) => ({ ...s, [id]: { ...previous, saving: false, error: message } }));
    try {
      const res = await fetch(`/api/restaurants/${id}/ai-settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        revert(describeAiSettingsError(err?.error, isTr));
        return;
      }
      const data = await res.json();
      setSettings((s) => ({
        ...s,
        [id]: {
          pulseAiEnabled: Boolean(data.pulseAiEnabled ?? true),
          enableAiDraft: Boolean(data.enableAiDraft),
          googleAiEnabled: Boolean(data.googleAiEnabled ?? true),
          aiDraftTone: (data.aiDraftTone as Tone) ?? "warm",
          loaded: true,
          saving: false,
          error: null,
        },
      }));
    } catch {
      revert(
        isTr
          ? "Bağlantı hatası, değişiklik geri alındı."
          : "Network error, the change was reverted.",
      );
    }
  };

  if (restaurants.length === 0) {
    return (
      <EmptyState
        title={isTr ? "Önce bir işletme ekleyin" : "Add a business first"}
        body={isTr ? "Yanıt tonu her işletme için ayrı seçilir." : "The reply tone is chosen per business."}
      />
    );
  }

  return (
    <>
      <SettingsCard
        title={isTr ? "Yanıt tonu" : "Reply tone"}
        description={
          isTr
            ? "Yanıt taslakları bu tonla yazılır. Tek bir yanıtta yine değiştirebilirsiniz."
            : "Reply drafts are written in this tone. You can still change it for a single reply."
        }
      >
        <ul className="pn-list -my-3">
          {restaurants.map((r) => {
            const s = settings[r.id];
            const loaded = Boolean(s?.loaded);
            const loadError = s?.loadError === true;
            const pulseEnabled = s?.pulseAiEnabled !== false;
            const tone = TONE_OPTIONS.find((opt) => opt.value === s?.aiDraftTone) ?? TONE_OPTIONS[0];
            const labelId = `tone-${r.id}`;
            return (
              <li key={r.id} className="py-4">
                <div className="grid gap-x-6 gap-y-2 sm:grid-cols-[minmax(0,1fr)_240px] sm:items-center">
                  <div className="min-w-0">
                    <h4 id={labelId} className="truncate text-[15px] font-medium text-pn-ink">
                      {r.name}
                    </h4>
                    {loaded && !loadError && pulseEnabled && (
                      <p className="mt-0.5 text-[13px] leading-[1.45] text-pn-muted">{isTr ? tone.descTr : tone.descEn}</p>
                    )}
                  </div>
                  {!loaded ? (
                    <SkBox className="h-11 w-full rounded-full" />
                  ) : loadError ? (
                    <button type="button" onClick={() => void retryLoad(r.id)} className="bz-btn justify-self-start sm:justify-self-end">
                      {isTr ? "Yeniden dene" : "Try again"}
                    </button>
                  ) : pulseEnabled ? (
                    <PulseSelect
                      value={tone.value}
                      onChange={(value) => void update(r.id, { aiDraftTone: value as Tone })}
                      options={TONE_OPTIONS.map((opt) => ({ value: opt.value, label: isTr ? opt.labelTr : opt.labelEn }))}
                      aria-labelledby={labelId}
                      disabled={Boolean(s?.saving)}
                    />
                  ) : null}
                </div>
                {loadError && (
                  <p className="mt-1 text-[13px] text-pn-negative">
                    {isTr ? "Ayar yüklenemedi." : "The setting could not be loaded."}
                  </p>
                )}
                {loaded && !loadError && !pulseEnabled && (
                  <PlanLockedNotice
                    module="pulseAi"
                    locale={isTr ? "tr" : "en"}
                    variant="inline"
                    businessName={r.name}
                    className="mt-2"
                  />
                )}
                <p role="status" className={s?.error ? "mt-2 text-[13px] text-pn-negative" : "sr-only"}>
                  {s?.error ?? (s?.saving ? (isTr ? "Kaydediliyor" : "Saving") : "")}
                </p>
              </li>
            );
          })}
        </ul>
      </SettingsCard>

      <p className="max-w-[72ch] px-1 pt-1 text-[13px] leading-[1.5] text-pn-muted">
        {isTr
          ? "Taslak yalnız “AI taslağı” düğmesine bastığınızda yazılır ve siz onaylamadan gönderilmez. Yorum metni yapay zekâ sağlayıcımıza (Anthropic, yedek olarak OpenAI) iletilir; müşteri aydınlatma metniniz bunu kapsamalı."
          : "A draft is written only when you press “AI draft”, and nothing is sent without your approval. The review text goes to our AI provider (Anthropic, with OpenAI as a backup); your customer privacy notice must cover this."}
      </p>

      {/* During the trial: Pulse AI is paid afterwards and how to keep it. */}
      <ModuleTrialNote module="pulseAi" locale={isTr ? "tr" : "en"} className="px-1" />
    </>
  );
}

export default BusinessPulseAiSettings;
