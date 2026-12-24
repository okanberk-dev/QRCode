'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Loader2, MoreHorizontal, Pencil, Plus, RotateCcw, Star, Store, Trash2, XCircle } from 'lucide-react';
import { AlertBanner, Badge, EmptyState, PulseMenu, PulseMenuDivider, PulseMenuItem, useConfirmDialog } from '@/components/ui';
import { PanoNumber } from '@/components/panel/pano/PanoNumber';
import { movedPlan, plansBySale } from '@/lib/plan-form';
import { PLAN_MODULES } from '@/lib/plan-modules-catalog';
import type { AdminPlanRow } from '@/lib/subscription-plans';
import PlanForm from './plans/PlanForm';

/**
 * The plans on /admin/plans (CLAUDE.md §15.2): the ones on sale as cards in the
 * order of the pricing page, then the ones taken off sale (their subscribers
 * keep renewing them). One form for everything; no price is edited on the card,
 * so a month never changes without its year.
 */

const tl = (n: number) => `${n.toLocaleString('tr-TR')} TL`;
const moduleName = (key: string) => PLAN_MODULES.find((m) => m.key === key)?.tr ?? key;

function subscribers(count: number): string {
  return count > 0 ? `${count} abone` : 'Abonesi yok';
}

export default function PlansManager({
  initialPlans,
  initialUsage = {},
}: {
  initialPlans: AdminPlanRow[];
  /** Paying subscribers per plan id, as the page was opened. */
  initialUsage?: Record<string, number>;
}) {
  const [plans, setPlans] = useState(initialPlans);
  /** The plan in the form; 'new' for an empty one. */
  const [editing, setEditing] = useState<AdminPlanRow | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'danger'; message: string } | null>(null);
  const [confirm, askConfirm] = useConfirmDialog();
  const { onSale, offSale } = plansBySale(plans);
  const usage = (id: string) => initialUsage[id] ?? 0;

  useEffect(() => {
    if (notice?.kind !== 'success') return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const reload = useCallback(async () => {
    const res = await fetch('/api/admin/plans', { cache: 'no-store' });
    if (!res.ok) return;
    const data = (await res.json()) as { data?: AdminPlanRow[] };
    if (Array.isArray(data.data)) setPlans(data.data);
  }, []);

  /** Runs one change; on failure the list stays as it is on the server and the reason is shown. */
  const run = async (job: () => Promise<Response[]>, done: string): Promise<boolean> => {
    setBusy(true);
    setNotice(null);
    try {
      const failed = (await job()).find((res) => !res.ok);
      if (failed) {
        const data = (await failed.json().catch(() => null)) as { message?: string; error?: string; activeSubscribers?: number } | null;
        const message =
          data?.error === 'PLAN_HAS_ACTIVE_SUBSCRIBERS'
            ? 'Bu pakette ödeyen abone var, silinemez. Satışı durdurmak için “Satıştan kaldır”ı kullanın; aboneler paketlerini korur.'
            : data?.message || data?.error || 'Değişiklik kaydedilemedi. Tekrar deneyin.';
        setNotice({ kind: 'danger', message });
        return false;
      }
      setNotice({ kind: 'success', message: done });
      return true;
    } catch {
      setNotice({ kind: 'danger', message: 'Bağlantı kurulamadı. Tekrar deneyin.' });
      return false;
    } finally {
      await reload().catch(() => undefined);
      setBusy(false);
    }
  };
  const patch = (id: string, body: Record<string, unknown>) =>
    fetch(`/api/admin/plans/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  const move = (id: string, step: -1 | 1) =>
    run(() => Promise.all(movedPlan(onSale, id, step).map((p) => patch(p.id, { sortOrder: p.sortOrder }))), 'Sıra değişti.');

  const askDelete = (plan: AdminPlanRow) =>
    askConfirm({
      title: `${plan.nameTr} silinsin mi?`,
      body: 'Paket geri gelmez. Yalnız satışı durdurmak istiyorsanız “Satıştan kaldır” yeter.',
      confirmLabel: 'Paketi sil',
      variant: 'danger',
      onConfirm: async () => {
        await run(async () => [await fetch(`/api/admin/plans/${plan.id}`, { method: 'DELETE' })], `${plan.nameTr} silindi.`);
      },
    });

  const askOffSale = (plan: AdminPlanRow) =>
    askConfirm({
      title: `${plan.nameTr} satıştan kalksın mı?`,
      body:
        usage(plan.id) > 0
          ? `Fiyat sayfasından kalkar. ${usage(plan.id)} abonesi paketini aynı fiyatla yenilemeye devam eder.`
          : 'Fiyat sayfasından kalkar. İstediğiniz zaman yeniden satışa alabilirsiniz.',
      confirmLabel: 'Satıştan kaldır',
      onConfirm: async () => {
        await run(async () => [await patch(plan.id, { isActive: false })], `${plan.nameTr} satıştan kalktı.`);
      },
    });

  const applyCatalog = (force: boolean) =>
    run(
      async () => [
        await fetch('/api/admin/plans/seed', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ force }) }),
      ],
      'Varsayılan paketler yazıldı.',
    );
  const askCatalog = () =>
    askConfirm({
      title: 'Varsayılan paketlere dönülsün mü?',
      body: 'Standart, Premium ve Franchise’ın fiyatı, maddeleri ve açtığı özellikler Buaze’nin varsayılanlarıyla yeniden yazılır; Genel, Başlangıç ve Büyüme satıştan kalkar. İndirim, düğme ve sıra değişmez, aboneler kendi fiyatını korur.',
      confirmLabel: 'Varsayılana dön',
      onConfirm: async () => {
        await applyCatalog(true);
      },
    });

  const menuFor = (plan: AdminPlanRow, index: number) => (
    <PulseMenu
      trigger={
        <button type="button" disabled={busy} className="pn-quiet-btn" aria-label={`${plan.nameTr}: diğer işler`}>
          <MoreHorizontal size={18} aria-hidden="true" />
        </button>
      }
    >
      {plan.isActive ? (
        <>
          {!plan.isFeatured && (
            <PulseMenuItem icon={<Star size={15} />} onSelect={() => void run(async () => [await patch(plan.id, { isFeatured: true })], `${plan.nameTr} öne çıktı.`)}>
              Öne çıkar
            </PulseMenuItem>
          )}
          <PulseMenuItem icon={<ArrowUp size={15} />} disabled={index === 0} onSelect={() => void move(plan.id, -1)}>
            Öne al
          </PulseMenuItem>
          <PulseMenuItem icon={<ArrowDown size={15} />} disabled={index === onSale.length - 1} onSelect={() => void move(plan.id, 1)}>
            Arkaya al
          </PulseMenuItem>
          <PulseMenuItem icon={<XCircle size={15} />} onSelect={() => askOffSale(plan)}>
            Satıştan kaldır
          </PulseMenuItem>
        </>
      ) : (
        <>
          <PulseMenuItem icon={<Pencil size={15} />} onSelect={() => setEditing(plan)}>
            Düzenle
          </PulseMenuItem>
          <PulseMenuItem icon={<Store size={15} />} onSelect={() => void run(async () => [await patch(plan.id, { isActive: true })], `${plan.nameTr} yeniden satışta.`)}>
            Yeniden satışa al
          </PulseMenuItem>
        </>
      )}
      <PulseMenuDivider />
      <PulseMenuItem danger icon={<Trash2 size={15} />} onSelect={() => askDelete(plan)}>
        Sil
      </PulseMenuItem>
    </PulseMenu>
  );

  return (
    <section aria-labelledby="plans-title" className="space-y-3">
      {confirm}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pt-3">
        <h2 id="plans-title" className="pn-card-title">
          Satıştaki paketler
        </h2>
        <div className="flex items-center gap-2">
          <PulseMenu
            trigger={
              <button type="button" disabled={busy} className="pn-icon-btn" aria-label="Paketler: diğer işler">
                {busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <MoreHorizontal size={18} aria-hidden="true" />}
              </button>
            }
          >
            <PulseMenuItem icon={<ExternalLink size={15} />} href="/tr/pricing">
              Fiyat sayfasını aç
            </PulseMenuItem>
            <PulseMenuItem icon={<RotateCcw size={15} />} onSelect={askCatalog}>
              Varsayılan paketlere dön
            </PulseMenuItem>
          </PulseMenu>
          <button type="button" onClick={() => setEditing('new')} className="bz-btn-primary inline-flex items-center gap-2">
            <Plus size={16} className="max-sm:hidden" aria-hidden="true" />
            Yeni paket
          </button>
        </div>
      </div>

      {notice && (
        <AlertBanner kind={notice.kind} onDismiss={() => setNotice(null)}>
          {notice.message}
        </AlertBanner>
      )}

      {onSale.length === 0 ? (
        <div className="bz-card p-5 sm:p-6">
          <EmptyState
            title="Satışta paket yok"
            body="Fiyat sayfası boş görünür. Buaze’nin üç paketini tek dokunuşla ekleyebilirsiniz."
            action={
              <button type="button" onClick={() => void applyCatalog(plans.length > 0)} disabled={busy} className="bz-btn">
                Varsayılan paketleri ekle
              </button>
            }
          />
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {onSale.map((plan, i) => (
            <li key={plan.id} className="bz-card flex flex-col p-5 sm:p-6">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[20px] font-medium leading-[1.3] text-pn-ink">
                    {plan.nameTr}
                    {plan.isFeatured && <Badge kind="info">Öne çıkan</Badge>}
                    {plan.discountActive && plan.discountValue != null && !plan.contactSales && (
                      <Badge kind="warn">{plan.discountType === 'fixed' ? `${tl(plan.discountValue)} indirim` : `%${plan.discountValue} indirim`}</Badge>
                    )}
                  </h3>
                  <p className="mt-1 text-[13px] text-pn-muted">{subscribers(usage(plan.id))}</p>
                </div>
                <div className="-mr-3 -mt-2 shrink-0">{menuFor(plan, i)}</div>
              </div>

              {plan.contactSales ? (
                <p className="mt-5 text-[28px] font-medium leading-none tracking-[-0.02em] text-pn-ink">Görüşmeyle</p>
              ) : (
                <p className="mt-5 flex items-baseline gap-1.5 leading-none">
                  <span className="pn-num text-[36px] text-pn-ink">
                    <PanoNumber value={plan.priceTry.toLocaleString('tr-TR')} locale="tr" plain />
                  </span>
                  <span className="text-[14px] text-pn-muted">TL / ay</span>
                </p>
              )}

              <dl className="mt-5 flex-1 space-y-2.5 text-[14px] leading-[1.45]">
                {!plan.contactSales && (
                  <>
                    <Line name="Yıllık" value={plan.priceYearlyTry ? tl(plan.priceYearlyTry) : 'Yazılmamış'} />
                    <Line name="Dolar" value={plan.priceUsd ? `$${plan.priceUsd} / ay${plan.priceYearlyUsd ? `, $${plan.priceYearlyUsd} / yıl` : ''}` : 'Yazılmamış'} />
                  </>
                )}
                <Line
                  name="İşletme"
                  value={
                    plan.maxBusinesses == null
                      ? 'Sınırsız'
                      : `${plan.maxBusinesses}${plan.maxExtraBusinesses && plan.extraBusinessPriceTry ? `, ek işletme ${tl(plan.extraBusinessPriceTry)}` : ''}`
                  }
                />
                <Line name="Açtığı" value={plan.modulesManaged ? plan.moduleKeys.map(moduleName).join(', ') || 'Yalnız mesai takibi' : 'Şalterler elle yönetilir'} />
                {!plan.contactSales && plan.paymentProvider !== 'paynkolay' && <Line name="Ödeme" value="Faturayla" />}
              </dl>

              <button type="button" onClick={() => setEditing(plan)} disabled={busy} className="bz-btn mt-6 self-start">
                Düzenle
              </button>
            </li>
          ))}
        </ul>
      )}

      {offSale.length > 0 && (
        <div className="bz-card p-5 sm:p-6">
          <h2 className="pn-card-title">Satıştan kalkanlar</h2>
          <p className="mt-1 text-[13px] leading-[1.5] text-pn-muted">
            Fiyat sayfasında görünmezler. Bu paketlerde ödeyenler aynı fiyatla yenilemeye devam eder.
          </p>
          <ul className="pn-list mt-3">
            {offSale.map((plan, i) => (
              <li key={plan.id} className="pn-list-row !min-h-[56px] !py-1">
                <span className="min-w-0 flex-1 text-[14px] text-pn-ink">
                  {plan.nameTr}
                  <span className="ml-2 text-pn-muted">{plan.contactSales ? 'görüşmeyle' : plan.priceTry > 0 ? `${tl(plan.priceTry)} / ay` : 'ücretsizdi'}</span>
                </span>
                <span className="shrink-0 text-[13px] text-pn-muted">{subscribers(usage(plan.id))}</span>
                <span className="-mr-3 shrink-0">{menuFor(plan, i)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {editing && (
        <PlanForm
          plan={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async (message) => {
            await reload().catch(() => undefined);
            setEditing(null);
            setNotice({ kind: 'success', message });
          }}
        />
      )}
    </section>
  );
}

function Line({ name, value }: { name: string; value: string }) {
  return (
    <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-x-3">
      <dt className="text-pn-muted">{name}</dt>
      <dd className="text-pn-ink">{value}</dd>
    </div>
  );
}
