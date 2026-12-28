'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, RotateCcw, ShieldCheck } from 'lucide-react';
import { AlertBanner, Modal, Tabs, type TabItem } from '@/components/ui';
import MemberInvoicesPanel from './MemberInvoicesPanel';
import { adminCanonicalAmount, parseAdminExtras } from '@/lib/admin-billing-rules';
import type { ExtraBusinessOffer } from '@/lib/subscription-plans';

interface MemberBillingModalProps {
  userId: string;
  email: string;
  name: string | null;
  onClose: () => void;
  onSaved: () => void;
}

interface TierCatalogRow {
  id: string;
  nameTr: string;
  nameEn: string;
  priceTry: number;
  priceUsd: number | null;
  priceYearlyTry: number | null;
  priceYearlyUsd: number | null;
  monthlyAmount: number | null;
  yearlyAmountTotal: number | null;
  yearlyAmountMonthly: number | null;
  /** Extra-business add-on (CLAUDE.md §15.2); null = the plan has none. */
  extraBusiness?: ExtraBusinessOffer | null;
  /** Contact-sales plan (Franchise): no list price, the agreed amount is typed in. */
  contactSales?: boolean;
  /** False for the owner's current plan once it is off sale. */
  isActive: boolean;
}

interface BillingForm {
  /** Canonical tier link (SubscriptionPlan.id veya '' = legacy/yok). */
  subscriptionPlanId: string;
  /** Legacy lifecycle bucket — `trial / monthly / yearly / enterprise / free`. */
  plan: string;
  status: string;
  renewsAt: string;
  paymentBrand: string;
  paymentLast4: string;
  amount: string;
  currency: string;
  billingCycle: string;
  extraBusinesses: string;
  companyName: string;
  taxNumber: string;
  billingAddress: string;
  billingCity: string;
  adminNotes: string;
}

const EMPTY: BillingForm = {
  subscriptionPlanId: '',
  plan: 'trial',
  status: 'active',
  renewsAt: '',
  paymentBrand: '',
  paymentLast4: '',
  amount: '',
  // §38.225 Stage 145 — USD-only fiyatlandırma default. Legacy TRY override
  // dropdown'da hâlâ mevcut (mevcut subscription'ları düzenlerken).
  currency: 'USD',
  billingCycle: '',
  extraBusinesses: '0',
  companyName: '',
  taxNumber: '',
  billingAddress: '',
  billingCity: '',
  adminNotes: '',
};

const PLAN_OPTIONS = [
  { v: 'trial', l: 'Deneme' },
  { v: 'monthly', l: 'Aylık' },
  { v: 'yearly', l: 'Yıllık' },
  { v: 'enterprise', l: 'Kurumsal' },
  { v: 'free', l: 'Ücretsiz' },
];
const STATUS_OPTIONS = [
  { v: 'active', l: 'Aktif' },
  { v: 'past_due', l: 'Ödeme bekliyor' },
  { v: 'canceled', l: 'İptal' },
];
const CURRENCY_OPTIONS = ['TRY', 'USD', 'EUR', 'GBP'];
const CYCLE_OPTIONS = [
  { v: '', l: '— Seçilmedi —' },
  { v: 'monthly', l: 'Aylık' },
  { v: 'yearly', l: 'Yıllık' },
];

const ERROR_LABELS: Record<string, string> = {
  invalid_plan: 'Geçersiz plan değeri.',
  invalid_subscription_plan_id: 'Seçili paket artık aktif değil — listeden yeniden seçin.',
  invalid_status: 'Geçersiz durum değeri.',
  invalid_renews_at: 'Geçersiz yenileme tarihi.',
  invalid_payment_brand: 'Ödeme markası 50 karakteri aşamaz.',
  invalid_payment_last4: 'Kart son 4 hanesi tam 4 rakam olmalı.',
  invalid_amount: 'Geçersiz tutar (0 - 9.999.999,99 arası).',
  invalid_currency: 'Geçersiz para birimi.',
  invalid_billing_cycle: 'Geçersiz fatura periyodu.',
  invalid_company_name: 'Şirket adı 200 karakteri aşamaz.',
  invalid_tax_number: 'VKN/TCKN 10 veya 11 hanelik rakam olmalı.',
  invalid_billing_address: 'Adres 500 karakteri aşamaz.',
  invalid_billing_city: 'Şehir 100 karakteri aşamaz.',
  invalid_admin_notes: 'Admin notu 2000 karakteri aşamaz.',
  invalid_extra_businesses: 'Ek işletme 0 ile 1000 arasında bir tam sayı olmalı.',
  free_plan_refused: 'Bu sahibin aktif bir paket aboneliği var. Ücretsiz kullanıma almak için önce aboneliği iptal edin.',
  plan_needs_package: 'Aylık ya da yıllık için önce yukarıdan bir paket seçin.',
  forbidden: 'Yetkisiz erişim.',
  user_not_found: 'Kullanıcı bulunamadı.',
};

function formatCurrency(value: number | null, currency: string): string {
  if (value == null) return '';
  if (currency === 'USD') return `$${value.toLocaleString('en-US')}`;
  if (currency === 'EUR') return `€${value.toLocaleString('en-US')}`;
  if (currency === 'GBP') return `£${value.toLocaleString('en-US')}`;
  return `₺${value.toLocaleString('tr-TR')}`;
}

export default function MemberBillingModal({
  userId,
  email,
  name,
  onClose,
  onSaved,
}: MemberBillingModalProps) {
  const [form, setForm] = useState<BillingForm>(EMPTY);
  const [catalog, setCatalog] = useState<TierCatalogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'plan' | 'invoices'>('plan');
  // Admin tutar kutusuna dokunduysa tier/cycle değişikliği auto-fill yapmaz
  // (CLAUDE.md §15.2 stale-override koruması).
  const amountTouchedRef = useRef(false);

  const tabs: TabItem[] = [
    { id: 'plan', label: 'Plan & Adres' },
    { id: 'invoices', label: 'Faturalar' },
  ];

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        // §38.224 — Modal her açıldığında fresh catalog fetch (Stage 139
        // PlansManager inline price edit sonrası /admin/plans sayfasındaki
        // tier fiyatları güncellenmiş olabilir). `cache: 'no-store'` ile
        // browser cache + Vercel edge cache bypass; modal canonical billing
        // amount'u her zaman fresh /admin/plans state'inden alır.
        const res = await fetch(`/api/admin/members/${userId}/billing`, {
          cache: 'no-store',
        });
        if (!res.ok) throw new Error('load_failed');
        const data = await res.json();
        if (cancelled) return;
        const sub = data.subscription;
        setCatalog(Array.isArray(data.catalog) ? data.catalog : []);
        setForm({
          subscriptionPlanId: sub?.subscriptionPlanId ?? '',
          plan: sub?.plan ?? data.user.planFromUser ?? 'trial',
          status: sub?.status ?? 'active',
          renewsAt: sub?.renewsAt ? sub.renewsAt.split('T')[0] : '',
          paymentBrand: sub?.paymentBrand ?? '',
          paymentLast4: sub?.paymentLast4 ?? '',
          amount: sub?.amount != null ? String(sub.amount) : '',
          currency: sub?.currency ?? 'USD',
          billingCycle: sub?.billingCycle ?? '',
          extraBusinesses: String(sub?.extraBusinesses ?? 0),
          companyName: sub?.companyName ?? '',
          taxNumber: sub?.taxNumber ?? '',
          billingAddress: sub?.billingAddress ?? '',
          billingCity: sub?.billingCity ?? '',
          adminNotes: sub?.adminNotes ?? '',
        });
        amountTouchedRef.current = sub?.amount != null;
      } catch {
        if (!cancelled) setError('Faturalandırma bilgileri yüklenemedi.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // §15.2 canonical resolver — admin tier+cycle seçince auto-fill için
  // expected amount hesaplama. Backend `resolveBillingAmount` ile aynı
  // mantık (USD/TRY × monthly/yearly), DB-validated input → rounding-safe.
  const selectedTier = useMemo(
    () =>
      form.subscriptionPlanId
        ? catalog.find((c) => c.id === form.subscriptionPlanId) ?? null
        : null,
    [form.subscriptionPlanId, catalog],
  );
  // Catalog amounts are resolved in USD (`resolveBillingAmount` defaults to USD
  // — CLAUDE.md §15.2 / §38.225 single-currency migration). Offering that
  // number while another currency is selected auto-filled a USD figure and
  // rendered it with the wrong symbol: picking Growth + TRY showed "₺40" for a
  // $40 tier, and accepting the autofill stored 40 TRY. No FX source exists, so
  // a non-USD subscription simply has no canonical amount — the admin types it.
  const canonicalCurrency = 'USD';
  // The canonical amount includes the extra businesses (plan + n × extra
  // price, a year = 10 months), the same total card checkout and renewal charge.
  const extrasCount = parseAdminExtras(form.extraBusinesses);
  const expectedAmount = useMemo<number | null>(() => {
    if (form.currency !== canonicalCurrency) return null;
    return adminCanonicalAmount(selectedTier, form.billingCycle, extrasCount);
  }, [selectedTier, form.billingCycle, form.currency, extrasCount]);
  // Extras the tier's price cannot cover (no USD extra price, or more than it offers).
  const extrasWithoutPrice =
    !!selectedTier &&
    extrasCount > 0 &&
    form.currency === canonicalCurrency &&
    (form.billingCycle === 'monthly' || form.billingCycle === 'yearly') &&
    expectedAmount == null;
  // "Marketing /pricing eşi" line: the tier price with the extras, in USD.
  const pricingMonthly =
    form.billingCycle === 'monthly' ? adminCanonicalAmount(selectedTier, 'monthly', extrasCount) : null;
  const pricingYearlyTotal =
    form.billingCycle === 'yearly' ? adminCanonicalAmount(selectedTier, 'yearly', extrasCount) : null;

  const applyTier = (id: string) => {
    setForm((f) => {
      const tier = id ? catalog.find((c) => c.id === id) ?? null : null;
      // Tier seçilirken cycle yoksa 'monthly' default (en yaygın). Legacy
      // plan field'ı (lifecycle bucket) cycle ile aynı tutulur — kullanıcı
      // tier+yearly seçtiğinde plan='yearly' otomatik set.
      const nextCycle = f.billingCycle || (tier ? 'monthly' : f.billingCycle);
      const nextPlan = nextCycle === 'yearly' || nextCycle === 'monthly' ? nextCycle : f.plan;
      const nextAmount =
        amountTouchedRef.current && f.amount
          ? f.amount
          : tier
            ? String(adminCanonicalAmount(tier, nextCycle, parseAdminExtras(f.extraBusinesses)) ?? '')
            : f.amount;
      return {
        ...f,
        subscriptionPlanId: id,
        billingCycle: nextCycle,
        plan: nextPlan,
        amount: nextAmount,
      };
    });
  };

  const applyCycle = (cycle: string) => {
    setForm((f) => {
      const nextPlan = cycle === 'yearly' || cycle === 'monthly' ? cycle : f.plan;
      const tier = f.subscriptionPlanId
        ? catalog.find((c) => c.id === f.subscriptionPlanId) ?? null
        : null;
      const nextAmount =
        amountTouchedRef.current && f.amount
          ? f.amount
          : tier
            ? String(adminCanonicalAmount(tier, cycle, parseAdminExtras(f.extraBusinesses)) ?? '')
            : f.amount;
      return { ...f, billingCycle: cycle, plan: nextPlan, amount: nextAmount };
    });
  };

  // Changing the extra businesses refills the amount unless the admin typed one.
  const applyExtras = (value: string) => {
    setForm((f) => {
      const tier = f.subscriptionPlanId
        ? catalog.find((c) => c.id === f.subscriptionPlanId) ?? null
        : null;
      // Same rule as applyTier / applyCycle: no canonical amount (no USD extra
      // price, more extras than the plan offers) clears the auto-filled one.
      const nextAmount =
        amountTouchedRef.current && f.amount
          ? f.amount
          : tier && f.currency === canonicalCurrency
            ? String(adminCanonicalAmount(tier, f.billingCycle, parseAdminExtras(value)) ?? '')
            : f.amount;
      return { ...f, extraBusinesses: value, amount: nextAmount };
    });
  };

  const resetAmountToCanonical = () => {
    amountTouchedRef.current = false;
    setForm((f) => ({
      ...f,
      amount: expectedAmount != null ? String(expectedAmount) : '',
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/admin/members/${userId}/billing`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: form.plan,
          status: form.status,
          renewsAt: form.renewsAt || null,
          subscriptionPlanId: form.subscriptionPlanId || null,
          paymentBrand: form.paymentBrand || null,
          paymentLast4: form.paymentLast4 || null,
          amount: form.amount === '' ? null : form.amount,
          currency: form.currency,
          billingCycle: form.billingCycle || null,
          extraBusinesses: form.extraBusinesses.trim() === '' ? 0 : Math.max(0, Math.floor(Number(form.extraBusinesses))),
          companyName: form.companyName || null,
          taxNumber: form.taxNumber || null,
          billingAddress: form.billingAddress || null,
          billingCity: form.billingCity || null,
          adminNotes: form.adminNotes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || ERROR_LABELS[data.error] || data.error || 'Kaydetme başarısız.');
      } else {
        setSuccess('Faturalandırma güncellendi.');
        onSaved();
        // Auto-close after a brief success flash
        setTimeout(onClose, 800);
      }
    } catch {
      setError('Bağlantı hatası.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      size={580}
      onClose={onClose}
      title={
        <div>
          <p className="text-[13px] font-medium text-pn-muted">FATURALANDIRMA</p>
          <h2 className="mt-1 text-[20px] font-medium tracking-[-0.015em] text-pn-ink">
            {name || email}
          </h2>
          <p className="mt-1 text-[12px] text-pn-muted">{email}</p>
        </div>
      }
    >
      {loading ? (
        <div className="flex items-center gap-2 py-10 justify-center text-[13px] text-pn-muted">
          <Loader2 size={14} className="animate-spin" />
          Yükleniyor…
        </div>
      ) : (
        <div className="space-y-5">
          <Tabs
            items={tabs}
            active={activeTab}
            onChange={(id) => setActiveTab(id as 'plan' | 'invoices')}
            ariaLabel="Faturalandırma sekmeleri"
          />

          {activeTab === 'invoices' ? (
            <MemberInvoicesPanel userId={userId} />
          ) : (
            <div className="space-y-5">
          {error && (
            <AlertBanner kind="danger" onDismiss={() => setError(null)}>
              {error}
            </AlertBanner>
          )}
          {success && (
            <AlertBanner kind="success" onDismiss={() => setSuccess(null)}>
              {success}
            </AlertBanner>
          )}

          {/* §15.2 canonical tier link — marketing /pricing kart tier'larıyla
              parity. Tier seçilince cycle + amount otomatik doldurulur; admin
              elle override edebilir (RotateCcw → kanonik tutara dön).
              Boş = legacy/enterprise/free → manuel akış. */}
          <Field
            label="Paket (marketing tier)"
            hint="/pricing sayfasındaki tier'lardan birini bağla → tutar otomatik doldurulur."
          >
            <select
              value={form.subscriptionPlanId}
              onChange={(e) => applyTier(e.target.value)}
              className="bz-input"
            >
              <option value="">— Tier bağlı değil (legacy / manuel) —</option>
              {catalog.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nameTr || t.nameEn}
                  {t.isActive ? '' : ' (satışta değil)'}
                </option>
              ))}
            </select>
          </Field>

          {/* Plan + Status — legacy bucket */}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Plan (lifecycle bucket)" hint="trial / monthly / yearly / enterprise / free">
              <select
                value={form.plan}
                onChange={(e) => setForm((f) => ({ ...f, plan: e.target.value }))}
                className="bz-input"
              >
                {PLAN_OPTIONS.map((p) => (
                  <option key={p.v} value={p.v}>
                    {p.l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Durum">
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                className="bz-input"
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.v} value={s.v}>
                    {s.l}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {/* Amount + Currency + Cycle — tier bağlı ise canonical auto-fill */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <Field
              label="Tutar"
              hint={
                expectedAmount != null && !amountTouchedRef.current
                  ? `Otomatik (${form.billingCycle === 'yearly' ? 'yıllık toplam' : 'aylık'}): ${formatCurrency(expectedAmount, form.currency)}`
                  : expectedAmount != null && amountTouchedRef.current
                    ? `Beklenen (tier'dan): ${formatCurrency(expectedAmount, form.currency)} — admin override'da`
                    : selectedTier?.contactSales
                      ? 'Görüşmeli paket (Franchise) — anlaşılan tutarı elle gir.'
                      : selectedTier && form.currency !== canonicalCurrency
                      ? `Paket fiyatları ${canonicalCurrency} tanımlı — ${form.currency} için tutarı elle gir.`
                      : extrasWithoutPrice
                        ? selectedTier?.extraBusiness && extrasCount > selectedTier.extraBusiness.max
                          ? `Paket en çok +${selectedTier.extraBusiness.max} ek işletme sunuyor — tutarı elle gir.`
                          : `Paketin ek işletme için ${canonicalCurrency} fiyatı yok — tutarı elle gir.`
                        : undefined
              }
            >
              <div className="flex items-stretch gap-2">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.amount}
                  onChange={(e) => {
                    amountTouchedRef.current = true;
                    setForm((f) => ({ ...f, amount: e.target.value }));
                  }}
                  placeholder={
                    expectedAmount != null
                      ? String(expectedAmount)
                      : '0.00'
                  }
                  className="bz-input flex-1"
                />
                {selectedTier && expectedAmount != null && amountTouchedRef.current ? (
                  <button
                    type="button"
                    onClick={resetAmountToCanonical}
                    title="Tier+cycle'a göre kanonik tutara dön"
                    className="bz-btn-ghost shrink-0 px-3"
                  >
                    <RotateCcw size={13} />
                  </button>
                ) : null}
              </div>
            </Field>
            <Field label="Para birimi">
              <select
                value={form.currency}
                onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))}
                className="bz-input"
              >
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Periyot">
              <select
                value={form.billingCycle}
                onChange={(e) => applyCycle(e.target.value)}
                className="bz-input"
              >
                {CYCLE_OPTIONS.map((c) => (
                  <option key={c.v} value={c.v}>
                    {c.l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Ek işletme">
              <input
                type="number"
                min={0}
                max={1000}
                value={form.extraBusinesses}
                onChange={(e) => applyExtras(e.target.value)}
                className="bz-input"
              />
            </Field>
          </div>

          {/* Canonical preview — tier+cycle seçildiğinde marketing /pricing'de
              gözükecek tutarı admin'e göster (parity reassurance). */}
          {selectedTier && form.billingCycle ? (
            <div className="rounded-[20px] bg-pn-canvas border border-pn-line px-3 py-2 text-[12px] text-pn-muted flex items-center gap-2">
              <ShieldCheck size={12} strokeWidth={2} className="text-pn-ink shrink-0" />
              <span>
                Marketing /pricing eşi:{' '}
                <strong className="text-pn-ink">
                  {selectedTier.nameTr || selectedTier.nameEn}
                </strong>{' '}
                ·{' '}
                {form.billingCycle === 'yearly' ? 'Yıllık' : 'Aylık'}
                {extrasCount > 0 ? ` · +${extrasCount} ek işletme` : null}
                {pricingYearlyTotal != null
                  ? ` · ${formatCurrency(Math.round(pricingYearlyTotal / 12), form.currency)}/ay (yıllık toplam ${formatCurrency(pricingYearlyTotal, form.currency)})`
                  : null}
                {pricingMonthly != null ? ` · ${formatCurrency(pricingMonthly, form.currency)}/ay` : null}
                {selectedTier.contactSales
                  ? ' · görüşmeli paket, anlaşılan tutarı elle girin'
                  : extrasCount > 0 && pricingYearlyTotal == null && pricingMonthly == null
                    ? ' · ek işletme fiyatı tanımlı değil'
                    : null}
              </span>
            </div>
          ) : null}

          <Field label="Yenileme tarihi">
            <input
              type="date"
              value={form.renewsAt}
              onChange={(e) => setForm((f) => ({ ...f, renewsAt: e.target.value }))}
              className="bz-input"
            />
          </Field>

          {/* Payment method */}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Kart markası" hint="Visa, Mastercard, Troy…">
              <input
                type="text"
                maxLength={50}
                value={form.paymentBrand}
                onChange={(e) => setForm((f) => ({ ...f, paymentBrand: e.target.value }))}
                placeholder="Visa"
                className="bz-input"
              />
            </Field>
            <Field label="Son 4 hane" hint="Sadece rakam">
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                pattern="[0-9]{4}"
                value={form.paymentLast4}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, '').slice(0, 4);
                  setForm((f) => ({ ...f, paymentLast4: v }));
                }}
                placeholder="4242"
                className="bz-input"
              />
            </Field>
          </div>

          {/* Billing address */}
          <Field label="Şirket / fatura unvanı">
            <input
              type="text"
              maxLength={200}
              value={form.companyName}
              onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
              placeholder="Ark Gıda A.Ş."
              className="bz-input"
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="VKN / TCKN" hint="10 veya 11 hane">
              <input
                type="text"
                inputMode="numeric"
                maxLength={11}
                value={form.taxNumber}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, '').slice(0, 11);
                  setForm((f) => ({ ...f, taxNumber: v }));
                }}
                placeholder="1234567890"
                className="bz-input"
              />
            </Field>
            <Field label="Şehir">
              <input
                type="text"
                maxLength={100}
                value={form.billingCity}
                onChange={(e) => setForm((f) => ({ ...f, billingCity: e.target.value }))}
                placeholder="İstanbul"
                className="bz-input"
              />
            </Field>
          </div>

          <Field label="Adres">
            <textarea
              rows={2}
              maxLength={500}
              value={form.billingAddress}
              onChange={(e) => setForm((f) => ({ ...f, billingAddress: e.target.value }))}
              placeholder="Maslak Mah. Büyükdere Cad. No:255"
              className="bz-input"
              style={{ resize: 'vertical' }}
            />
          </Field>

          <Field label="Admin notu" hint="Sadece admin panelde görünür · 2000 karakter">
            <textarea
              rows={2}
              maxLength={2000}
              value={form.adminNotes}
              onChange={(e) => setForm((f) => ({ ...f, adminNotes: e.target.value }))}
              placeholder="Örn. yıllık 2 ay ücretsiz indirim uygulandı."
              className="bz-input"
              style={{ resize: 'vertical' }}
            />
          </Field>

          <div className="flex items-start gap-1.5 text-[12px] text-pn-muted leading-[1.55]">
            <ShieldCheck size={12} className="mt-0.5 shrink-0" strokeWidth={2} />
            <span>
              Değişiklikler audit log&apos;a kaydedilir (admin.billing.update). Müşteri yalnızca okuma erişimine sahiptir.
            </span>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="bz-btn-ghost flex-1"
            >
              Vazgeç
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="bz-btn-primary flex-1 disabled:opacity-50"
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} strokeWidth={2} />}
              Kaydet
            </button>
          </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-[13px] font-medium text-pn-muted block">{label}</label>
      {children}
      {hint && <p className="text-[12px] text-pn-muted leading-[1.55]">{hint}</p>}
    </div>
  );
}
