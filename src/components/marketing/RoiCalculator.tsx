'use client';

import { useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, Loader2 } from 'lucide-react';
import type { Locale } from '@/lib/translations';
import { getRecaptchaToken } from '@/lib/recaptcha-client';
import RecaptchaNotice from '@/components/RecaptchaNotice';
import {
  ROI_DEFAULTS,
  ROI_HOURLY_LIMITS,
  ROI_LIMITS,
  ROI_SECTORS,
  ROI_SECTOR_LABELS,
  computeRoi,
  formatHours,
  formatRoiMoney,
  normalizeRoiInputs,
  roiCurrency,
  type RoiSector,
} from '@/lib/roi/roi-model';
import type { RoiPlanOption } from '@/lib/roi/roi-plans';
import { parseRoiCustomCost } from '@/lib/roi/roi-custom-cost';

export type { RoiPlanOption };

interface RoiCalculatorProps {
  locale: Locale;
  plans: RoiPlanOption[];
}

const COPY = {
  tr: {
    formTitle: 'İşletmenizin bilgileri',
    customers: 'Aylık müşteri sayısı',
    hourly: 'Bir çalışma saatinin maliyeti (TL)',
    hourlyHint: 'Yanıtları yazan kişinin saatlik maliyeti.',
    plan: 'Buaze planı',
    planHint: 'Pulse AI taslakları ayrı bir modüldür: ücretsiz Genel pakete aylık ücretle eklenir. Karşılaştırma için Pulse AI modülünün kartla ödenen aylık TL fiyatı (KDV dahil) kullanılır; Franchise fiyatı görüşmede belirlendiği için listede yoktur.',
    planNone: 'Plan seçmeden hesapla',
    customCost: 'Aylık Buaze maliyeti (TL)',
    customCostPlaceholder: 'Tutarı yazın',
    customCostHint: 'Güncel fiyatlar fiyatlandırma sayfasındadır.',
    pricingLink: 'Fiyatlandırma',
    assumptions: 'Varsayımlar',
    assumptionsNote:
      'Bu oranlar yalnızca başlangıç değeridir; Buaze verisi ya da araştırma sonucu değildir. Kendi deneyiminize göre değiştirin.',
    ratingRate: 'QR kodu okutup puan veren müşteri oranı',
    replyShare: 'Yanıt yazdığınız geri bildirim oranı',
    minutesManual: 'Bir yanıtı elle yazma süresi',
    minutesDraft: 'Pulse AI taslağıyla yanıt süresi',
    minuteUnit: 'dk',
    perMonth: '/ ay',
    resultTitle: 'Tahmini zaman tasarrufu',
    hoursPerMonth: (h: string) => `${h} saat / ay`,
    timeValue: 'Bu sürenin tahmini değeri',
    planCost: 'Plan maliyeti',
    monthlyDiff: 'Tahmini aylık fark',
    yearlyDiff: '12 ayda tahmini fark',
    noPlan: 'Farkı görmek için bir plan seçin ya da aylık maliyeti yazın.',
    kpiRatings: 'Tahmini puan / ay',
    kpiReplies: 'Yanıt / ay',
    kpiManual: 'Elle yanıt süresi',
    kpiDraft: 'Taslakla yanıt süresi',
    hoursShort: (h: string) => `${h} sa`,
    coverage: 'Bugün harcadığınız sürede yanıt verebileceğiniz puan oranı',
    disclaimer:
      'Sonuçlar girdiğiniz değerlere dayanan tahminlerdir; garanti değildir. Hesap, daha fazla yorumun ya da geri kazanılan müşterilerin gelire etkisini içermez.',
    liveSummary: (h: string, diff: string | null) =>
      `Tahmini zaman tasarrufu ayda ${h} saat.${diff ? ` Tahmini aylık fark ${diff}.` : ''}`,
    leadTitle: 'Tahmini raporu e-postayla alın',
    leadBody:
      'Bu hesabın özeti ve PDF’i birkaç dakika içinde e-postanıza gelir. İsterseniz ekibimiz kurulum için sizinle iletişime geçer.',
    name: 'İşletme adı',
    namePlaceholder: 'İşletmenizin adı',
    sector: 'İşletme türü',
    email: 'E-posta',
    emailPlaceholder: 'ad@isletmeniz.com',
    phone: 'Telefon (isteğe bağlı)',
    consentA: 'Raporun e-postayla gönderilmesini ve Buaze ekibinin benimle iletişime geçmesini onaylıyorum. Ayrıntılar için ',
    consentLink: 'gizlilik politikasına',
    consentB: ' bakın.',
    privacyHref: '/tr/gizlilik',
    privacyNote:
      'Bilgilerinizi satmayız. Raporu e-posta sağlayıcımız Resend ile gönderiyoruz; özeti hazırlamak için işletme adı, türü ve girdiğiniz değerler yapay zekâ sağlayıcımıza (Anthropic, yedek olarak OpenAI) gönderilir, e-posta adresiniz gönderilmez.',
    submit: 'Raporu gönder',
    sentTitle: 'Raporunuz yolda',
    sentBody: 'Tahmini raporunuz ve PDF’i birkaç dakika içinde e-postanıza gelir. Görmezseniz spam ve promosyonlar klasörüne bakın.',
    errName: 'İşletme adı en az 2 karakter olmalı.',
    errEmail: 'Geçerli bir e-posta adresi yazın.',
    errConsent: 'Devam etmek için onay kutusunu işaretleyin.',
    errRate: 'Çok sık denediniz. Birkaç dakika sonra tekrar deneyin.',
    errInvalidEmail: 'E-posta adresi geçersiz.',
    errGeneric: 'Gönderilemedi. Lütfen tekrar deneyin.',
    errNetwork: 'Bağlantı hatası. Lütfen tekrar deneyin.',
    honeypot: 'Web sitesi (boş bırakın)',
  },
  en: {
    formTitle: 'About your business',
    customers: 'Customers per month',
    hourly: 'Cost of one working hour (USD)',
    hourlyHint: 'Hourly cost of the person who writes the replies.',
    plan: 'Buaze plan',
    planHint: 'Pulse AI drafts are a separate module, added to the free General plan for a monthly price. The comparison uses the monthly USD list price of the Pulse AI module; the Franchise price is agreed in a meeting, so it is not listed.',
    planNone: 'Calculate without a plan',
    customCost: 'Monthly Buaze cost (USD)',
    customCostPlaceholder: 'Enter an amount',
    customCostHint: 'Current prices are on the pricing page.',
    pricingLink: 'Pricing',
    assumptions: 'Assumptions',
    assumptionsNote:
      'These rates are only starting values, not Buaze data or research results. Change them to match your own experience.',
    ratingRate: 'Share of customers who scan the QR code and rate',
    replyShare: 'Share of feedback you reply to',
    minutesManual: 'Time to write a reply by hand',
    minutesDraft: 'Time to reply with a Pulse AI draft',
    minuteUnit: 'min',
    perMonth: '/ mo',
    resultTitle: 'Estimated time saved',
    hoursPerMonth: (h: string) => `${h} hours / month`,
    timeValue: 'Estimated value of that time',
    planCost: 'Plan cost',
    monthlyDiff: 'Estimated monthly difference',
    yearlyDiff: 'Estimated difference over 12 months',
    noPlan: 'Pick a plan or enter a monthly cost to see the difference.',
    kpiRatings: 'Estimated ratings / mo',
    kpiReplies: 'Replies / mo',
    kpiManual: 'Writing by hand',
    kpiDraft: 'With drafts',
    hoursShort: (h: string) => `${h} h`,
    coverage: 'Share of ratings you could answer in the time you spend today',
    disclaimer:
      'Results are estimates based on the values you enter, not a guarantee. The calculation leaves out any revenue effect of more reviews or customers you win back.',
    liveSummary: (h: string, diff: string | null) =>
      `Estimated time saved: ${h} hours a month.${diff ? ` Estimated monthly difference: ${diff}.` : ''}`,
    leadTitle: 'Get the estimate by e-mail',
    leadBody:
      'A summary of this calculation and a PDF reach your inbox within a few minutes. If you like, our team will contact you to help with setup.',
    name: 'Business name',
    namePlaceholder: 'Your business name',
    sector: 'Type of business',
    email: 'E-mail',
    emailPlaceholder: 'you@yourbusiness.com',
    phone: 'Phone (optional)',
    consentA: 'I agree to receive the report by e-mail and to be contacted by the Buaze team. See the ',
    consentLink: 'privacy policy',
    consentB: ' for details.',
    privacyHref: '/en/privacy',
    privacyNote:
      'We do not sell your details. The report is sent through our e-mail provider, Resend. To write the summary, your business name, type and the values you entered are sent to our AI provider (Anthropic, with OpenAI as a backup); your e-mail address is not.',
    submit: 'Send the report',
    sentTitle: 'Your report is on its way',
    sentBody: 'Your estimate and its PDF reach your inbox within a few minutes. If you cannot see it, check your spam and promotions folders.',
    errName: 'Business name must be at least 2 characters.',
    errEmail: 'Enter a valid e-mail address.',
    errConsent: 'Tick the consent box to continue.',
    errRate: 'Too many attempts. Please try again in a few minutes.',
    errInvalidEmail: 'Invalid e-mail address.',
    errGeneric: 'Could not send. Please try again.',
    errNetwork: 'Connection error. Please try again.',
    honeypot: 'Website (leave empty)',
  },
} as const;

function sliderFill(value: number, min: number, max: number): string {
  return `${Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100))}%`;
}

function RangeField({
  id,
  label,
  hint,
  value,
  display,
  min,
  max,
  step,
  minLabel,
  maxLabel,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  minLabel: string;
  maxLabel: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="rt-field">
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="rt-label">
          {label}
        </label>
        <output htmlFor={id} className="shrink-0 font-[family-name:var(--rt-font-display)] text-[22px] font-medium leading-[28px] tabular-nums">
          {display}
        </output>
      </div>
      {hint ? <p className="rt-hint">{hint}</p> : null}
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={display}
        onChange={(e) => onChange(Number(e.target.value))}
        className="rt-range"
        style={{ ['--rt-fill' as string]: sliderFill(value, min, max) }}
      />
      <div className="rt-hint flex justify-between">
        <span>{minLabel}</span>
        <span>{maxLabel}</span>
      </div>
    </div>
  );
}

/** Label, control and error text of one form field. */
function LeadField({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="rt-field">
      <span className="rt-label">{label}</span>
      {children}
      {error ? (
        <span role="alert" className="rt-error">
          {error}
        </span>
      ) : null}
    </label>
  );
}

/**
 * ROI calculator (/roi). Every number comes from the visitor's own inputs
 * (src/lib/roi/roi-model.ts): it estimates the time Pulse AI drafts save on
 * replies and compares its value with the real monthly plan price from the
 * DB. No rating projections, revenue multipliers or cohort statistics.
 */
export default function RoiCalculator({ locale, plans }: RoiCalculatorProps) {
  const lang: 'tr' | 'en' = locale === 'en' ? 'en' : 'tr';
  const copy = COPY[lang];
  const uid = useId();
  const defaults = ROI_DEFAULTS[lang];
  const L = ROI_LIMITS;
  // TL on the Turkish page, USD on the English page (roi-model roiCurrency).
  const currency = roiCurrency(lang);
  const hourlyLimits = ROI_HOURLY_LIMITS[currency];
  const money = (n: number, opts?: { signed?: boolean }) => formatRoiMoney(n, lang, opts);
  const numLocale = lang === 'tr' ? 'tr-TR' : 'en-US';
  const fmt = (n: number) => n.toLocaleString(numLocale);

  const [monthlyCustomers, setMonthlyCustomers] = useState<number>(defaults.monthlyCustomers);
  const [ratingRatePct, setRatingRatePct] = useState<number>(defaults.ratingRatePct);
  const [replySharePct, setReplySharePct] = useState<number>(defaults.replySharePct);
  const [minutesManual, setMinutesManual] = useState<number>(defaults.minutesManual);
  const [minutesWithDraft, setMinutesWithDraft] = useState<number>(defaults.minutesWithDraft);
  const [hourlyCost, setHourlyCost] = useState<number>(defaults.hourlyCost);
  const [planId, setPlanId] = useState<string>(() => plans[0]?.id ?? '');
  const [customCost, setCustomCost] = useState<string>('');

  const selectedPlan = plans.find((p) => p.id === planId) ?? null;
  const planMonthly = plans.length > 0
    ? selectedPlan
      ? selectedPlan.priceMonthly
      : null
    : // Major units ("999" → 999 TL), like plan prices; "1.250" and "1,250.50" both parse (§12.4).
      parseRoiCustomCost(customCost);

  const inputs = useMemo(
    () =>
      normalizeRoiInputs(
        { monthlyCustomers, ratingRatePct, replySharePct, minutesManual, minutesWithDraft, hourlyCost, planMonthly },
        lang,
      ),
    [monthlyCustomers, ratingRatePct, replySharePct, minutesManual, minutesWithDraft, hourlyCost, planMonthly, lang],
  );
  const result = useMemo(() => computeRoi(inputs), [inputs]);

  const hoursSaved = formatHours(result.hoursSaved, lang);
  const monthlyDiff =
    result.monthlyDifference === null ? null : money(result.monthlyDifference, { signed: true });
  const yearlyDiff =
    result.yearlyDifference === null ? null : money(result.yearlyDifference, { signed: true });

  function setManual(value: number) {
    setMinutesManual(value);
    if (minutesWithDraft > value) setMinutesWithDraft(value);
  }
  function setDraft(value: number) {
    setMinutesWithDraft(Math.min(value, minutesManual));
  }

  // ─── Lead form ────────────────────────────────────────────────────────
  const [leadName, setLeadName] = useState('');
  const [leadSector, setLeadSector] = useState<RoiSector>('restaurant');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadConsent, setLeadConsent] = useState(false);
  const [leadErrors, setLeadErrors] = useState<{ name?: string; email?: string; consent?: string }>({});
  const [leadStatus, setLeadStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [leadServerError, setLeadServerError] = useState<string | null>(null);
  // Honeypot: bots fill it, people never see it (server drops such posts).
  const [honeypotValue, setHoneypotValue] = useState('');
  // Submission velocity check on the server (bots submit within seconds).
  const formStartedAtRef = useRef<number>(Date.now());

  function validateLead() {
    const errors: typeof leadErrors = {};
    if (leadName.trim().length < 2) errors.name = copy.errName;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(leadEmail.trim())) errors.email = copy.errEmail;
    if (!leadConsent) errors.consent = copy.errConsent;
    setLeadErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleLeadSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLeadServerError(null);
    if (!validateLead()) return;
    setLeadStatus('sending');
    try {
      const recaptchaToken = await getRecaptchaToken('roi_save').catch(() => null);
      const res = await fetch('/api/roi/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: leadEmail.trim(),
          restaurantName: leadName.trim(),
          phone: leadPhone.trim() || undefined,
          recaptchaToken,
          locale: lang,
          projection: {
            version: 3,
            // Money values below are in this currency; the server re-derives
            // it from the locale and re-reads the plan price itself.
            currency,
            sector: leadSector,
            planId: selectedPlan?.id ?? null,
            planName: selectedPlan?.name ?? null,
            inputs,
            result,
          },
          website_url: honeypotValue,
          formStartedAt: formStartedAtRef.current,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        const code = data?.error;
        setLeadServerError(
          code === 'rate_limited' ? copy.errRate : code === 'invalid_email' ? copy.errInvalidEmail : copy.errGeneric,
        );
        setLeadStatus('error');
        return;
      }
      setLeadStatus('sent');
    } catch {
      setLeadServerError(copy.errNetwork);
      setLeadStatus('error');
    }
  }

  const minuteDisplay = (n: number) => `${n} ${copy.minuteUnit}`;
  const pct = (n: number) => (lang === 'tr' ? `%${n}` : `${n}%`);

  return (
    <div className="grid gap-16 lg:gap-24">
      <p className="sr-only" aria-live="polite">
        {copy.liveSummary(hoursSaved, monthlyDiff)}
      </p>

      <div className="rt-tool">
        <form aria-labelledby={`${uid}-form-title`} onSubmit={(e) => e.preventDefault()} className="rt-form">
          <h2 id={`${uid}-form-title`} className="rt-form__title">
            {copy.formTitle}
          </h2>

          <RangeField
            id={`${uid}-customers`}
            label={copy.customers}
            value={monthlyCustomers}
            display={fmt(monthlyCustomers)}
            min={L.monthlyCustomers.min}
            max={L.monthlyCustomers.max}
            step={L.monthlyCustomers.step}
            minLabel={fmt(L.monthlyCustomers.min)}
            maxLabel={fmt(L.monthlyCustomers.max)}
            onChange={setMonthlyCustomers}
          />

          <RangeField
            id={`${uid}-hourly`}
            label={copy.hourly}
            hint={copy.hourlyHint}
            value={hourlyCost}
            display={money(hourlyCost)}
            min={hourlyLimits.min}
            max={hourlyLimits.max}
            step={hourlyLimits.step}
            minLabel={money(hourlyLimits.min)}
            maxLabel={money(hourlyLimits.max)}
            onChange={setHourlyCost}
          />

          {plans.length > 0 ? (
            <fieldset className="rt-field">
              <legend>{copy.plan}</legend>
              <p className="rt-hint">{copy.planHint}</p>
              <div className="rt-options mt-2">
                {plans.map((plan) => (
                  <label key={plan.id}>
                    <input
                      type="radio"
                      name={`${uid}-plan`}
                      value={plan.id}
                      checked={plan.id === planId}
                      onChange={() => setPlanId(plan.id)}
                      className="sr-only"
                    />
                    <span>
                      <span>{plan.name}</span>
                      <span className="tabular-nums">
                        {money(plan.priceMonthly)} {copy.perMonth}
                      </span>
                    </span>
                  </label>
                ))}
                <label>
                  <input type="radio" name={`${uid}-plan`} value="" checked={planId === ''} onChange={() => setPlanId('')} className="sr-only" />
                  <span>{copy.planNone}</span>
                </label>
              </div>
            </fieldset>
          ) : (
            <div className="rt-field">
              <label htmlFor={`${uid}-cost`}>{copy.customCost}</label>
              <input
                id={`${uid}-cost`}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={customCost}
                onChange={(e) => setCustomCost(e.target.value.replace(/[^0-9.,]/g, '').slice(0, 9))}
                placeholder={copy.customCostPlaceholder}
                className="rt-input"
              />
              <p className="rt-hint">
                {copy.customCostHint}{' '}
                <Link href={`/${lang}/pricing`} className="rt-link">
                  {copy.pricingLink}
                </Link>
              </p>
            </div>
          )}

          <fieldset className="grid gap-7 border-t border-[var(--rt-line-2)] pt-7">
            <legend className="sr-only">{copy.assumptions}</legend>
            <div>
              <p className="rt-t-h5" aria-hidden="true">
                {copy.assumptions}
              </p>
              <p className="rt-hint mt-1">{copy.assumptionsNote}</p>
            </div>
            <RangeField
              id={`${uid}-rating`}
              label={copy.ratingRate}
              value={ratingRatePct}
              display={pct(ratingRatePct)}
              min={L.ratingRatePct.min}
              max={L.ratingRatePct.max}
              step={L.ratingRatePct.step}
              minLabel={pct(L.ratingRatePct.min)}
              maxLabel={pct(L.ratingRatePct.max)}
              onChange={setRatingRatePct}
            />
            <RangeField
              id={`${uid}-reply`}
              label={copy.replyShare}
              value={replySharePct}
              display={pct(replySharePct)}
              min={L.replySharePct.min}
              max={L.replySharePct.max}
              step={L.replySharePct.step}
              minLabel={pct(L.replySharePct.min)}
              maxLabel={pct(L.replySharePct.max)}
              onChange={setReplySharePct}
            />
            <RangeField
              id={`${uid}-manual`}
              label={copy.minutesManual}
              value={minutesManual}
              display={minuteDisplay(minutesManual)}
              min={L.minutesManual.min}
              max={L.minutesManual.max}
              step={L.minutesManual.step}
              minLabel={minuteDisplay(L.minutesManual.min)}
              maxLabel={minuteDisplay(L.minutesManual.max)}
              onChange={setManual}
            />
            <RangeField
              id={`${uid}-draft`}
              label={copy.minutesDraft}
              value={minutesWithDraft}
              display={minuteDisplay(minutesWithDraft)}
              min={L.minutesWithDraft.min}
              max={L.minutesWithDraft.max}
              step={L.minutesWithDraft.step}
              minLabel={minuteDisplay(L.minutesWithDraft.min)}
              maxLabel={minuteDisplay(L.minutesWithDraft.max)}
              onChange={setDraft}
            />
          </fieldset>
        </form>

        <div id="roi-result" className="rt-result">
          <h2 className="rt-t-h3">{copy.resultTitle}</h2>
          <p className="rt-t-display tabular-nums">{copy.hoursPerMonth(hoursSaved)}</p>

          <dl className="rt-result__rows">
            <div>
              <dt>{copy.timeValue}</dt>
              <dd>
                {money(result.timeValue)} {copy.perMonth}
              </dd>
            </div>
            {result.planMonthly !== null ? (
              <>
                <div>
                  <dt>{copy.planCost}</dt>
                  <dd>
                    {money(result.planMonthly)} {copy.perMonth}
                  </dd>
                </div>
                <div data-on="true">
                  <dt>{copy.monthlyDiff}</dt>
                  <dd>{monthlyDiff}</dd>
                </div>
                <div>
                  <dt>{copy.yearlyDiff}</dt>
                  <dd>{yearlyDiff}</dd>
                </div>
              </>
            ) : null}
            <div>
              <dt>{copy.kpiRatings}</dt>
              <dd>{fmt(result.ratingsPerMonth)}</dd>
            </div>
            <div>
              <dt>{copy.kpiReplies}</dt>
              <dd>{fmt(result.repliesPerMonth)}</dd>
            </div>
            <div>
              <dt>{copy.kpiManual}</dt>
              <dd>{copy.hoursShort(formatHours(result.hoursManual, lang))}</dd>
            </div>
            <div>
              <dt>{copy.kpiDraft}</dt>
              <dd>{copy.hoursShort(formatHours(result.hoursWithDrafts, lang))}</dd>
            </div>
            <div>
              <dt>{copy.coverage}</dt>
              <dd>
                {pct(result.coverageNowPct)} → {pct(result.coverageSameTimePct)}
              </dd>
            </div>
          </dl>
          {result.planMonthly === null ? <p>{copy.noPlan}</p> : null}
          <p className="rt-t-sm" style={{ color: 'rgba(255,255,255,.72)' }}>
            {copy.disclaimer}
          </p>
        </div>
      </div>

      {leadStatus === 'sent' ? (
        <div className="rt-panel grid gap-3" role="status">
          <h2 className="rt-t-h2">{copy.sentTitle}</h2>
          <p className="rt-t-lead">{copy.sentBody}</p>
        </div>
      ) : (
        <form onSubmit={handleLeadSubmit} noValidate className="rt-answer" aria-labelledby={`${uid}-lead-title`}>
          <div className="rt-faq__aside">
            <h2 id={`${uid}-lead-title`} className="rt-t-h2">
              {copy.leadTitle}
            </h2>
            <p className="rt-t-muted">{copy.leadBody}</p>
          </div>

          <div className="grid gap-6">
            <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, overflow: 'hidden' }}>
              <label htmlFor={`${uid}-website`}>{copy.honeypot}</label>
              <input
                id={`${uid}-website`}
                name="website_url"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypotValue}
                onChange={(e) => setHoneypotValue(e.target.value)}
              />
            </div>

            <div className="grid items-start gap-6 sm:grid-cols-2 sm:gap-4">
              <LeadField label={copy.name} error={leadErrors.name}>
                <input
                  type="text"
                  value={leadName}
                  onChange={(e) => setLeadName(e.target.value)}
                  className="rt-input"
                  placeholder={copy.namePlaceholder}
                  autoComplete="organization"
                  enterKeyHint="next"
                  maxLength={120}
                  aria-invalid={leadErrors.name ? true : undefined}
                />
              </LeadField>
              <LeadField label={copy.sector}>
                <select value={leadSector} onChange={(e) => setLeadSector(e.target.value as RoiSector)} className="rt-input cursor-pointer">
                  {ROI_SECTORS.map((key) => (
                    <option key={key} value={key}>
                      {ROI_SECTOR_LABELS[lang][key]}
                    </option>
                  ))}
                </select>
              </LeadField>
              <LeadField label={copy.email} error={leadErrors.email}>
                <input
                  type="email"
                  value={leadEmail}
                  onChange={(e) => setLeadEmail(e.target.value)}
                  className="rt-input"
                  placeholder={copy.emailPlaceholder}
                  autoComplete="email"
                  inputMode="email"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="next"
                  maxLength={200}
                  aria-invalid={leadErrors.email ? true : undefined}
                />
              </LeadField>
              <LeadField label={copy.phone}>
                <input
                  type="tel"
                  value={leadPhone}
                  onChange={(e) => setLeadPhone(e.target.value)}
                  className="rt-input"
                  autoComplete="tel"
                  inputMode="tel"
                  enterKeyHint="send"
                  maxLength={40}
                />
              </LeadField>
            </div>

            <div className="rt-check">
              <input
                id={`${uid}-consent`}
                type="checkbox"
                checked={leadConsent}
                onChange={(e) => setLeadConsent(e.target.checked)}
                aria-invalid={!!leadErrors.consent}
                aria-describedby={leadErrors.consent ? `${uid}-consent-error` : undefined}
              />
              <label htmlFor={`${uid}-consent`}>
                {copy.consentA}
                <Link href={copy.privacyHref} className="rt-link">
                  {copy.consentLink}
                </Link>
                {copy.consentB}
                {leadErrors.consent ? (
                  <span id={`${uid}-consent-error`} role="alert" className="rt-error mt-1">
                    {leadErrors.consent}
                  </span>
                ) : null}
              </label>
            </div>

            {leadServerError ? (
              <p role="alert" className="rt-error">
                <AlertCircle size={16} aria-hidden="true" />
                {leadServerError}
              </p>
            ) : null}

            <button type="submit" disabled={leadStatus === 'sending'} className="rt-btn rt-btn--primary justify-self-start">
              {leadStatus === 'sending' ? <Loader2 className="animate-spin" size={18} aria-hidden="true" /> : null}
              {copy.submit}
            </button>
            <div className="grid gap-2">
              <p className="rt-hint">{copy.privacyNote}</p>
              <RecaptchaNotice locale={lang} />
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
