'use client';

import { useMemo, useState } from 'react';
import { Loader2, Puzzle } from 'lucide-react';
import { APSwitch, AlertBanner } from '@/components/ui';
import { moduleBody } from '@/lib/module-addon-copy';
import { isMembershipModule, type PlanModuleKey } from '@/lib/plan-modules-catalog';

/**
 * Add-on module prices on /admin/plans (CLAUDE.md §5.2, §15.2): per module the
 * monthly TL and USD price and whether it is sold. GET/PUT
 * /api/admin/module-addons (superadmin, audit-logged, revalidates /pricing).
 * An empty or 0 TL price means "not sold". Yearly = 10 months. A package's own
 * modules are never sold to its owners; running subscriptions keep their
 * add-ons and pay the new price from their next payment.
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
  nameTr: string;
  priceTry: string;
  priceUsd: string;
  isActive: boolean;
}

const MAX_TRY = 100_000;
const MAX_USD = 10_000;

/** Membership modules (staff hours) come with every subscription: no price to set. */
function toDraft(rows: readonly ModuleAddonAdminRow[]): Draft[] {
  return rows.filter((r) => !isMembershipModule(r.key)).map((r) => ({
    key: r.key,
    nameTr: r.nameTr,
    priceTry: r.priceTry != null && r.priceTry > 0 ? String(r.priceTry) : '',
    priceUsd: r.priceUsd != null && r.priceUsd > 0 ? String(r.priceUsd) : '',
    isActive: r.isActive,
  }));
}

/** '' → null; a whole number in range → it; anything else → undefined (invalid). */
function parsePrice(value: string, max: number): number | null | undefined {
  const v = value.trim();
  if (v === '') return null;
  if (!/^\d+$/.test(v)) return undefined;
  const n = Number(v);
  return n <= max ? n : undefined;
}

function sameDraft(a: Draft[], b: Draft[]): boolean {
  return a.length === b.length && a.every((d, i) => {
    const o = b[i];
    return d.key === o.key && d.priceTry.trim() === o.priceTry.trim() && d.priceUsd.trim() === o.priceUsd.trim() && d.isActive === o.isActive;
  });
}

export default function ModuleAddonsManager({ initialAddons }: { initialAddons: ModuleAddonAdminRow[] }) {
  const [saved, setSaved] = useState<Draft[]>(() => toDraft(initialAddons));
  const [draft, setDraft] = useState<Draft[]>(() => toDraft(initialAddons));
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'danger'; message: string } | null>(null);

  const dirty = !sameDraft(draft, saved);
  const errors = useMemo(
    () =>
      draft.map((d) => ({
        priceTry: parsePrice(d.priceTry, MAX_TRY) === undefined,
        priceUsd: parsePrice(d.priceUsd, MAX_USD) === undefined,
      })),
    [draft],
  );
  const invalid = errors.some((e) => e.priceTry || e.priceUsd);

  const update = (key: PlanModuleKey, patch: Partial<Draft>) =>
    setDraft((prev) => prev.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  const save = async () => {
    if (invalid || saving) return;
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
      const json = (await res.json()) as { addons?: ModuleAddonAdminRow[] };
      const next = toDraft(json.addons ?? []);
      setSaved(next);
      setDraft(next);
      setNotice({
        kind: 'success',
        message: 'Modül fiyatları kaydedildi. Fiyatlandırma sayfası güncellendi; yeni fiyat bir sonraki ödemeden itibaren geçerlidir.',
      });
    } catch {
      setNotice({ kind: 'danger', message: 'Modül fiyatları kaydedilemedi. Lütfen tekrar deneyin.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="module-addons-title" className="bz-card mt-4 p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pn-accent text-pn-olive"
          >
            <Puzzle size={17} strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <h2 id="module-addons-title" className="pn-card-title">
              Modül eklentileri
            </h2>
            <p className="mt-1 max-w-[720px] text-[13px] leading-[1.55] text-[#737373]">
              Kartla ödeyen bir işletme sahibi, paketinde olmayan modülü aylık ücretle hesabına ekleyebilir; modül tüm
              işletmelerinde açılır. Fiyat boşsa ya da modül kapalıysa satılmaz. Yıllık ödemede 10 ayın fiyatı alınır.
              Mevcut aboneler yeni fiyatı bir sonraki ödemelerinde öder. Mesai takibi satılmaz; ücretli her üyelikte
              dahildir.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={save}
          disabled={!dirty || invalid || saving}
          className="bz-btn-primary inline-flex shrink-0 items-center gap-2 self-start disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? <Loader2 size={14} className="animate-spin" aria-hidden /> : null}
          {saving ? 'Kaydediliyor…' : 'Kaydet'}
        </button>
      </div>

      {notice ? (
        <div className="mt-4">
          <AlertBanner kind={notice.kind} onDismiss={() => setNotice(null)}>
            {notice.message}
          </AlertBanner>
        </div>
      ) : null}

      <ul className="mt-5 space-y-2">
        {draft.map((d, i) => {
          const err = errors[i];
          const tryId = `addon-${d.key}-try`;
          const usdId = `addon-${d.key}-usd`;
          const sold = d.isActive && (parsePrice(d.priceTry, MAX_TRY) ?? 0) > 0;
          return (
            <li
              key={d.key}
              className="pn-row flex-col items-stretch gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_140px_120px_auto] lg:items-center lg:gap-4"
            >
              <div className="min-w-0">
                <p className="text-[14px] font-medium text-pn-ink">{d.nameTr}</p>
                <p className="mt-0.5 text-[12px] leading-[1.45] text-[#737373]">
                  {moduleBody(d.key, 'tr')}
                  {d.key === 'googleReviews' ? ' Google erişimi açılmadan satışa açmayın.' : ''}
                </p>
                <p className={`mt-1 text-[12px] ${sold ? 'text-pn-ink' : 'text-[#9A9A9A]'}`}>
                  {sold ? 'Satışta' : 'Satılmıyor'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 lg:contents">
                <div>
                  <label htmlFor={tryId} className="mb-1 block text-[12px] text-[#737373]">
                    Aylık TL
                  </label>
                  <input
                    id={tryId}
                    inputMode="numeric"
                    value={d.priceTry}
                    onChange={(e) => update(d.key, { priceTry: e.target.value })}
                    placeholder="Satılmıyor"
                    aria-invalid={err.priceTry || undefined}
                    aria-describedby={err.priceTry ? `${tryId}-err` : undefined}
                    className="bz-input w-full tabular-nums"
                  />
                  {err.priceTry ? (
                    <p id={`${tryId}-err`} className="mt-1 text-[12px] text-[#D92D20]">
                      0–{MAX_TRY.toLocaleString('tr-TR')} arası tam sayı
                    </p>
                  ) : null}
                </div>
                <div>
                  <label htmlFor={usdId} className="mb-1 block text-[12px] text-[#737373]">
                    Aylık USD
                  </label>
                  <input
                    id={usdId}
                    inputMode="numeric"
                    value={d.priceUsd}
                    onChange={(e) => update(d.key, { priceUsd: e.target.value })}
                    placeholder="—"
                    aria-invalid={err.priceUsd || undefined}
                    aria-describedby={err.priceUsd ? `${usdId}-err` : undefined}
                    className="bz-input w-full tabular-nums"
                  />
                  {err.priceUsd ? (
                    <p id={`${usdId}-err`} className="mt-1 text-[12px] text-[#D92D20]">
                      0–{MAX_USD.toLocaleString('tr-TR')} arası tam sayı
                    </p>
                  ) : null}
                </div>
              </div>
              <APSwitch
                size="sm"
                checked={d.isActive}
                onChange={(next) => update(d.key, { isActive: next })}
                label="Satışta"
                ariaLabel={`${d.nameTr} satışta`}
              />
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[12px] leading-[1.5] text-[#737373]">
        USD fiyatı İngilizce sayfada bilgi için gösterilir; kartla ödeme her zaman TL fiyattan alınır.
      </p>
    </section>
  );
}
