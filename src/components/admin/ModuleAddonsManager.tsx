'use client';

import { useState } from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';
import { APSwitch, AlertBanner } from '@/components/ui';
import { isMembershipModule, type PlanModuleKey } from '@/lib/plan-modules-catalog';

/**
 * What owners who once bought single modules renew them for (CLAUDE.md §15.2).
 * Modules are no longer sold one by one; the page shows this only while
 * somebody still pays for one, folded away. GET/PUT /api/admin/module-addons
 * (superadmin, audit-logged). An empty price or a closed switch means the
 * module is not renewed. A year costs ten months.
 */

export interface ModuleAddonAdminRow {
  key: PlanModuleKey;
  nameTr: string;
  nameEn: string;
  priceTry: number | null;
  priceUsd: number | null;
  isActive: boolean;
  sortOrder: number;
}

interface Draft {
  key: PlanModuleKey;
  name: string;
  priceTry: string;
  priceUsd: string;
  isActive: boolean;
}

const MAX_TRY = 100_000;
const MAX_USD = 10_000;

/** Membership modules (staff hours) come with every subscription: no price to set. */
function toDraft(rows: readonly ModuleAddonAdminRow[]): Draft[] {
  return rows
    .filter((r) => !isMembershipModule(r.key))
    .map((r) => ({
      key: r.key,
      name: r.nameTr,
      priceTry: r.priceTry ? String(r.priceTry) : '',
      priceUsd: r.priceUsd ? String(r.priceUsd) : '',
      isActive: r.isActive,
    }));
}

/** '' → null; a whole number in range → it; anything else → undefined (cannot be saved). */
function parsePrice(value: string, max: number): number | null | undefined {
  const v = value.trim();
  if (v === '') return null;
  if (!/^\d+$/.test(v)) return undefined;
  const n = Number(v);
  return n <= max ? n : undefined;
}

export default function ModuleAddonsManager({
  initialAddons,
  inUse,
}: {
  initialAddons: ModuleAddonAdminRow[];
  /** Subscribers who still pay for a single module. */
  inUse: number;
}) {
  const [saved, setSaved] = useState<Draft[]>(() => toDraft(initialAddons));
  const [draft, setDraft] = useState<Draft[]>(saved);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'danger'; message: string } | null>(null);

  if (inUse === 0) return null;

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const wrong = draft.find((d) => parsePrice(d.priceTry, MAX_TRY) === undefined || parsePrice(d.priceUsd, MAX_USD) === undefined);
  const update = (key: PlanModuleKey, patch: Partial<Draft>) =>
    setDraft((prev) => prev.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  const save = async () => {
    if (wrong) {
      setNotice({ kind: 'danger', message: `${wrong.name} için tam sayı yazın.` });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/module-addons', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          addons: draft.map((d) => ({
            key: d.key,
            priceTry: parsePrice(d.priceTry, MAX_TRY) ?? null,
            priceUsd: parsePrice(d.priceUsd, MAX_USD) ?? null,
            isActive: d.isActive,
          })),
        }),
      });
      if (!res.ok) throw new Error(`save ${res.status}`);
      const next = toDraft(((await res.json()) as { addons?: ModuleAddonAdminRow[] }).addons ?? []);
      setSaved(next);
      setDraft(next);
      setNotice({ kind: 'success', message: 'Kaydedildi. Aboneler bir sonraki ödemelerinde yeni fiyatı öder.' });
    } catch {
      setNotice({ kind: 'danger', message: 'Kaydedilemedi. Tekrar deneyin.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <details className="group bz-card px-5 sm:px-6">
      <summary className="flex min-h-[64px] cursor-pointer list-none items-center gap-3 rounded-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent [&::-webkit-details-marker]:hidden">
        <h2 className="pn-card-title min-w-0 flex-1">Eski modül fiyatları</h2>
        <span className="shrink-0 text-[14px] text-pn-muted">{inUse} abone ödüyor</span>
        <ChevronDown
          size={18}
          aria-hidden="true"
          className="shrink-0 text-pn-muted transition-transform duration-150 group-open:rotate-180"
        />
      </summary>

      <div className="pb-6">
        <p className="max-w-[68ch] text-[14px] leading-[1.55] text-pn-muted">
          Modüller artık tek tek satılmıyor. Eskiden almış olanlar bu fiyatla yeniler; yıllıkta 10 ay ödenir. Fiyatı
          siler ya da yenilemeyi kapatırsanız modül, o abonenin bir sonraki ödemesinde kapanır.
        </p>

        <ul className="pn-list mt-4">
          {draft.map((d) => (
            <li key={d.key} className="pn-list-row flex-wrap !gap-x-4 !gap-y-3 !py-4">
              <span className="min-w-0 flex-1 basis-[220px] text-[15px] text-pn-ink">{d.name}</span>
              <Price
                label={`${d.name}, ayda TL`}
                unit="TL"
                value={d.priceTry}
                wrong={parsePrice(d.priceTry, MAX_TRY) === undefined}
                onChange={(priceTry) => update(d.key, { priceTry })}
              />
              <Price
                label={`${d.name}, ayda dolar`}
                unit="$"
                value={d.priceUsd}
                wrong={parsePrice(d.priceUsd, MAX_USD) === undefined}
                onChange={(priceUsd) => update(d.key, { priceUsd })}
              />
              <APSwitch
                size="sm"
                checked={d.isActive}
                onChange={(isActive) => update(d.key, { isActive })}
                label="Yenilenir"
                ariaLabel={`${d.name} yenilenebilir`}
              />
            </li>
          ))}
        </ul>

        {notice && (
          <div className="mt-4">
            <AlertBanner kind={notice.kind} onDismiss={() => setNotice(null)}>
              {notice.message}
            </AlertBanner>
          </div>
        )}

        <button type="button" onClick={save} disabled={!dirty || saving} aria-busy={saving || undefined} className="bz-btn mt-4 inline-flex items-center gap-2">
          {saving && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
          Fiyatları kaydet
        </button>
      </div>
    </details>
  );
}

function Price({ label, unit, value, wrong, onChange }: { label: string; unit: string; value: string; wrong: boolean; onChange: (value: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-[14px] text-pn-muted">
      <span className="sr-only">{label}</span>
      <input
        inputMode="numeric"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={wrong || undefined}
        className="bz-input w-[92px] text-right tabular-nums"
      />
      <span aria-hidden="true">{unit}</span>
    </label>
  );
}
