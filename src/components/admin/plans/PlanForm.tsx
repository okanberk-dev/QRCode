'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { AlertBanner, APCheckbox, APSwitch, Field, Modal, Segmented } from '@/components/ui';
import {
  EMPTY_PLAN_FORM,
  planFormBody,
  planFormProblem,
  planToForm,
  yearFollowsMonth,
  yearOfTen,
  type PlanFormState,
  type PlanSale,
} from '@/lib/plan-form';
import { PLAN_MODULES, isMembershipModule } from '@/lib/plan-modules-catalog';
import type { AdminPlanRow } from '@/lib/subscription-plans';

/**
 * New plan / edit plan (CLAUDE.md §15.2). In the order the owner reads the
 * card: name, price, businesses, what it opens, the words, where it shows. A
 * year follows the month as ten months until another price is written.
 */

const SALE: ReadonlyArray<{ id: PlanSale; label: string; note: string }> = [
  { id: 'card', label: 'Kartla', note: 'İşletme sahibi fiyat sayfasında ve panelinde kartla öder. Her ödeme bir ay ya da bir yıl açar; otomatik çekim yoktur.' },
  { id: 'manual', label: 'Faturayla', note: 'Fiyat görünür, kartla ödeme düğmesi çıkmaz. Faturayı işletme sahibinin sayfasından siz kesersiniz.' },
  { id: 'meeting', label: 'Görüşmeyle', note: 'Fiyat yerine “Size özel fiyat” ve görüşme düğmesi çıkar. Franchise gibi pazarlıklı satışlar için.' },
];

function Part({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="border-t border-pn-line pt-6 first:border-0 first:pt-0">
      <h3 id={id} className="text-[16px] font-medium text-pn-ink">
        {title}
      </h3>
      {note && <p className="mt-1 text-[13px] leading-[1.5] text-pn-muted">{note}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

export default function PlanForm({
  plan,
  onClose,
  onSaved,
}: {
  /** The plan being edited; null for a new one. */
  plan: AdminPlanRow | null;
  onClose: () => void;
  onSaved: (message: string) => Promise<void> | void;
}) {
  const [start] = useState<PlanFormState>(() => (plan ? planToForm(plan) : EMPTY_PLAN_FORM));
  const [form, setForm] = useState<PlanFormState>(start);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);

  const set = (patch: Partial<PlanFormState>) => setForm((f) => ({ ...f, ...patch }));
  /** A new month moves the year with it, unless the year was priced on its own. */
  const setMonth = (month: 'priceTry' | 'priceUsd', year: 'priceYearlyTry' | 'priceYearlyUsd', value: string) =>
    setForm((f) => ({ ...f, [month]: value, ...(yearFollowsMonth(f[month], f[year]) ? { [year]: yearOfTen(value) } : {}) }));

  const say = (message: string) => {
    setError(message);
    top.current?.scrollIntoView({ block: 'start' });
  };

  const save = async () => {
    const problem = planFormProblem(form);
    if (problem) return say(problem);
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(plan ? `/api/admin/plans/${plan.id}` : '/api/admin/plans', {
        method: plan ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(planFormBody(form)),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { message?: string; error?: string } | null;
        say(data?.message || data?.error || 'Kaydedilemedi. Tekrar deneyin.');
        return;
      }
      await onSaved(plan ? `${form.nameTr.trim()} kaydedildi. Fiyat sayfası ve panel birazdan yenisini gösterir.` : `${form.nameTr.trim()} oluşturuldu.`);
    } catch {
      say('Bağlantı kurulamadı. Tekrar deneyin.');
    } finally {
      setSaving(false);
    }
  };

  const number = (key: keyof PlanFormState, extra: { onChange?: (value: string) => void; placeholder?: string } = {}) => ({
    type: 'text' as const,
    inputMode: 'numeric' as const,
    autoComplete: 'off',
    value: form[key] as string,
    onChange: (e: { target: { value: string } }) => (extra.onChange ? extra.onChange(e.target.value) : set({ [key]: e.target.value })),
    placeholder: extra.placeholder,
    className: 'bz-input w-full tabular-nums',
  });
  const words = (key: keyof PlanFormState) => ({
    value: form[key] as string,
    onChange: (e: { target: { value: string } }) => set({ [key]: e.target.value }),
    className: 'bz-input w-full',
  });
  const priced = form.sale !== 'meeting';

  return (
    <Modal
      onClose={() => !saving && onClose()}
      size={760}
      title={plan ? `${plan.nameTr} paketini düzenle` : 'Yeni paket'}
      closeGuard={() => JSON.stringify(form) !== JSON.stringify(start)}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={saving} className="bz-btn">
            Vazgeç
          </button>
          <button type="button" onClick={save} disabled={saving} aria-busy={saving || undefined} className="bz-btn-primary inline-flex items-center gap-2">
            {saving && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
            {plan ? 'Kaydet' : 'Paketi oluştur'}
          </button>
        </>
      }
    >
      <div ref={top} className="space-y-6">
        {error && <AlertBanner kind="danger">{error}</AlertBanner>}

        <Part title="Ad ve açıklama">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Türkçe ad">
              <input type="text" {...words('nameTr')} />
            </Field>
            <Field label="İngilizce ad">
              <input type="text" {...words('nameEn')} />
            </Field>
            <Field label="Türkçe açıklama">
              <textarea rows={2} {...words('descriptionTr')} />
            </Field>
            <Field label="İngilizce açıklama">
              <textarea rows={2} {...words('descriptionEn')} />
            </Field>
          </div>
        </Part>

        <Part title="Ödeme ve fiyat">
          <div>
            <Segmented
              ariaLabel="Nasıl ödenir"
              items={SALE.map(({ id, label }) => ({ id, label }))}
              value={form.sale}
              onChange={(sale) => set({ sale })}
              fill
            />
            <p className="mt-3 text-[13px] leading-[1.5] text-pn-muted">{SALE.find((s) => s.id === form.sale)?.note}</p>
          </div>
          {priced && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Aylık (TL, KDV dahil)">
                  <input {...number('priceTry', { onChange: (v) => setMonth('priceTry', 'priceYearlyTry', v) })} />
                </Field>
                <Field label="Yıllık toplam (TL)">
                  <input {...number('priceYearlyTry')} />
                </Field>
                <Field label="Aylık (dolar)">
                  <input {...number('priceUsd', { onChange: (v) => setMonth('priceUsd', 'priceYearlyUsd', v) })} />
                </Field>
                <Field label="Yıllık toplam (dolar)">
                  <input {...number('priceYearlyUsd')} />
                </Field>
              </div>
              <p className="text-[13px] leading-[1.5] text-pn-muted">
                Yıllık fiyat 10 ay olarak kendiliğinden yazılır (“2 ay ücretsiz”); isterseniz değiştirin. Karttan her
                zaman TL çekilir, dolar yalnız İngilizce sayfada görünür.
              </p>
            </>
          )}
        </Part>

        <Part title="İşletme sayısı" note={priced ? 'Sahip bundan fazla işletme açmak isterse ek işletme öder. Yıllıkta o da 10 aydır.' : undefined}>
          <div className={`grid gap-4 ${priced ? 'grid-cols-2 sm:grid-cols-4' : 'sm:grid-cols-2'}`}>
            <Field label="Pakette">
              <input {...number('maxBusinesses', { placeholder: 'Sınırsız' })} />
            </Field>
            {priced && (
              <>
                <Field label="En çok ek">
                  <input {...number('maxExtraBusinesses', { placeholder: 'Yok' })} />
                </Field>
                <Field label="Ek, ayda TL">
                  <input {...number('extraBusinessPriceTry')} />
                </Field>
                <Field label="Ek, ayda dolar">
                  <input {...number('extraBusinessPriceUsd')} />
                </Field>
              </>
            )}
          </div>
        </Part>

        <Part title="Açtığı özellikler" note="Mesai takibi ve personel paneli ücretli her pakette vardır, burada seçilmez.">
          <APSwitch
            checked={form.modulesManaged}
            onChange={(modulesManaged) => set({ modulesManaged })}
            label="Özellikleri bu paket belirlesin"
            sublabel="Paket ödenince seçtikleriniz açılır, diğerleri kapanır. İşletme sayfasında elle sabitlediğiniz şalterler değişmez."
          />
          {form.modulesManaged && (
            <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
              {PLAN_MODULES.filter((m) => !isMembershipModule(m.key)).map((m) => (
                <APCheckbox
                  key={m.key}
                  checked={form.moduleKeys.includes(m.key)}
                  onChange={(on) => set({ moduleKeys: on ? [...form.moduleKeys, m.key] : form.moduleKeys.filter((k) => k !== m.key) })}
                  label={m.tr}
                />
              ))}
            </div>
          )}
        </Part>

        <Part title="Kartta yazanlar">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Maddeler (Türkçe)" hint="Her satır bir madde">
              <textarea rows={7} {...words('featuresTr')} />
            </Field>
            <Field label="Maddeler (İngilizce)" hint="Her satır bir madde">
              <textarea rows={7} {...words('featuresEn')} />
            </Field>
            <Field label="Düğme (Türkçe)">
              <input type="text" {...words('buttonTextTr')} />
            </Field>
            <Field label="Düğme (İngilizce)">
              <input type="text" {...words('buttonTextEn')} />
            </Field>
          </div>
          <Field label="Düğmenin gittiği sayfa">
            <input type="text" {...words('buttonHref')} />
          </Field>
        </Part>

        <Part title="Görünürlük">
          <APSwitch
            checked={form.isActive}
            onChange={(isActive) => set({ isActive })}
            label="Satışta"
            sublabel="Kapatırsanız fiyat sayfasından kalkar; bu pakette ödeyenler aynı fiyatla yenilemeye devam eder."
          />
          <APSwitch
            checked={form.isFeatured}
            onChange={(isFeatured) => set({ isFeatured })}
            label="Öne çıkan paket"
            sublabel="Fiyat sayfasında işaretli görünür. Aynı anda tek paket öne çıkar."
          />
          {priced && (
            <APSwitch
              checked={form.discountActive}
              onChange={(discountActive) => set({ discountActive })}
              label="İndirim"
              sublabel="Aylık fiyat indirimli görünür ve indirimli çekilir. Yıllıkta da indirim istiyorsanız yıllık toplamı değiştirin."
            />
          )}
          {priced && form.discountActive && (
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Yüzde kaç">
                <input {...number('discountPercent')} />
              </Field>
              <Field label="Etiket (Türkçe)">
                <input type="text" {...words('discountLabelTr')} />
              </Field>
              <Field label="Etiket (İngilizce)">
                <input type="text" {...words('discountLabelEn')} />
              </Field>
            </div>
          )}
        </Part>
      </div>
    </Modal>
  );
}
