'use client';

// Loyalty program setup (wizard, 3 steps) and editing (one page) — §60.
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, Coffee, Croissant, Loader2, Plus, Scissors, Send, Sparkles, Store, Trash2, UtensilsCrossed } from 'lucide-react';
import { AlertBanner, APSwitch, Field, PulseSelect } from '@/components/ui';
import {
  WIZARD_BACK_CLASS,
  WIZARD_NEXT_CLASS,
  WizardChoice,
  WizardFooter,
  WizardPanel,
  WizardSteps,
} from '@/components/ui/WizardSteps';
import LoyaltyCardFace from '@/components/loyalty/LoyaltyCardFace';
import StampGlyph from '@/components/loyalty/StampGlyph';
import {
  earnRuleLine,
  LOYALTY_LIMITS as L,
  LOYALTY_STAMP_SHAPES,
  LOYALTY_TEMPLATES,
  rewardRuleLine,
  STAMP_SHAPE_LABELS,
  type LoyaltyKind,
  type LoyaltyTemplate,
} from '@/lib/loyalty';
import {
  draftToBody,
  loyaltyFetch,
  loyaltyMessage,
  type ProgramDraft,
  type ProgramDto,
  type StatsDto,
} from './loyalty-client';

const TEMPLATE_ICON: Record<LoyaltyTemplate['key'], typeof Coffee> = {
  cafe: Coffee,
  restaurant: UtensilsCrossed,
  barber: Scissors,
  beauty: Sparkles,
  bakery: Croissant,
  general: Store,
};

const SWATCHES: ReadonlyArray<{ value: string; name: { tr: string; en: string } }> = [
  { value: '#0A0A0A', name: { tr: 'Siyah', en: 'Black' } },
  { value: '#1F3A2E', name: { tr: 'Koyu yeşil', en: 'Dark green' } },
  { value: '#7A1F2B', name: { tr: 'Bordo', en: 'Burgundy' } },
  { value: '#1E3A8A', name: { tr: 'Lacivert', en: 'Navy' } },
  { value: '#6B21A8', name: { tr: 'Mor', en: 'Purple' } },
  { value: '#C2410C', name: { tr: 'Kiremit', en: 'Terracotta' } },
  { value: '#C6F24E', name: { tr: 'Lime', en: 'Lime' } },
  { value: '#F5E6C8', name: { tr: 'Krem', en: 'Cream' } },
];

export function draftFromTemplate(key: LoyaltyTemplate['key'], locale: 'tr' | 'en'): ProgramDraft {
  const t = LOYALTY_TEMPLATES.find((x) => x.key === key) ?? LOYALTY_TEMPLATES[LOYALTY_TEMPLATES.length - 1];
  return {
    name: t.name[locale],
    kind: t.kind,
    pointsPerVisit: t.pointsPerVisit,
    pointsPerSpend: t.pointsPerSpend,
    spendStep: t.spendStep,
    welcomeBonus: t.welcomeBonus,
    visitCooldownMinutes: t.visitCooldownMinutes,
    expiryDays: t.expiryDays,
    birthdayReward: t.birthdayReward?.[locale] ?? '',
    tiers: t.tiers.map((x) => ({ name: x.name[locale], minVisits: x.minVisits, perk: x.perk[locale] })),
    accentColor: null,
    terms: '',
    template: t.key,
    stampShape: t.stampShape,
    isActive: false,
    rewards: t.rewards.map((r) => ({ title: r.title[locale], description: '', cost: r.cost, isActive: true })),
  };
}

function NumberInput({
  value,
  onChange,
  min,
  max,
  id,
  ariaLabel,
  suffix,
}: {
  value: number;
  onChange: (n: number) => void;
  min: number;
  max: number;
  id?: string;
  ariaLabel?: string;
  suffix?: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={Number.isFinite(value) ? value : ''}
        aria-label={ariaLabel}
        onChange={(e) => {
          const n = Number.parseInt(e.target.value, 10);
          onChange(Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min);
        }}
        className="bz-input w-24 tabular-nums"
      />
      {suffix && <span className="text-[13px] text-pn-muted">{suffix}</span>}
    </div>
  );
}

interface Props {
  locale: 'tr' | 'en';
  restaurantId: string;
  restaurantName: string;
  mode: 'wizard' | 'edit';
  initialDraft: ProgramDraft;
  /** The business's logo (customer page): it can be the stamp. */
  logoUrl?: string | null;
  /** Members already exist: the card type can no longer change. */
  kindLocked?: boolean;
  canManage: boolean;
  onSaved: (program: ProgramDto, stats: StatsDto) => void;
  /** Wizard only: an alternative to the whole setup (join an existing card), shown on the first step. */
  intro?: ReactNode;
}

export default function ProgramEditor({
  locale,
  restaurantId,
  restaurantName,
  mode,
  initialDraft,
  logoUrl = null,
  kindLocked = false,
  canManage,
  onSaved,
  intro,
}: Props) {
  const tr = locale === 'tr';
  const [draft, setDraft] = useState<ProgramDraft>(initialDraft);
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState<'draft' | 'publish' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const set = <K extends keyof ProgramDraft>(key: K, value: ProgramDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const stampMax = draft.kind === 'stamps';
  /** "damga" / "puan": the words follow the card that is being set up. */
  const unit = stampMax ? (tr ? 'damga' : 'stamps') : tr ? 'puan' : 'points';

  const stepProblem = (index: number): string | null => {
    if (index === 1) {
      if (!draft.name.trim()) return tr ? 'Karta bir ad verin.' : 'Give the card a name.';
      if (!draft.rewards.some((r) => r.isActive && r.title.trim() && r.cost >= 1)) {
        return tr ? 'En az bir ödül ekleyin.' : 'Add at least one reward.';
      }
      if (draft.rewards.some((r) => !r.title.trim())) return tr ? 'Ödül adlarını doldurun.' : 'Fill in the reward names.';
      if (draft.kind === 'points' && draft.pointsPerVisit <= 0 && (draft.pointsPerSpend <= 0 || draft.spendStep <= 0)) {
        return tr ? 'Ziyaret başına ya da harcamaya göre puan tanımlayın.' : 'Set points per visit or per spend.';
      }
    }
    return null;
  };

  const save = async (kind: 'draft' | 'publish' | 'save') => {
    const problem = stepProblem(1);
    if (problem) {
      setError(problem);
      if (mode === 'wizard') setStep(1);
      return;
    }
    setSaving(kind);
    setError(null);
    setNotice(null);
    try {
      const body = draftToBody({ ...draft, isActive: kind === 'publish' ? true : kind === 'draft' ? false : draft.isActive });
      const res = await loyaltyFetch<{ program: ProgramDto; stats: StatsDto }>(`/api/restaurants/${restaurantId}/loyalty`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      setDraft((d) => ({
        ...d,
        isActive: res.program.isActive,
        rewards: res.program.rewards.map((r) => ({ id: r.id, title: r.title, description: r.description ?? '', cost: r.cost, isActive: r.isActive })),
      }));
      if (mode === 'edit') setNotice(tr ? 'Kaydedildi.' : 'Saved.');
      onSaved(res.program, res.stats);
    } catch (err) {
      setError(loyaltyMessage(err, locale));
    } finally {
      setSaving(null);
    }
  };

  const preview = useMemo(
    () => (
      <LoyaltyCardFace
        businessName={restaurantName}
        programName={draft.name || (tr ? 'Sadakat kartı' : 'Loyalty card')}
        kind={draft.kind}
        balance={Math.max(draft.welcomeBonus, draft.kind === 'stamps' ? 3 : 120)}
        rewards={draft.rewards.filter((r) => r.title.trim())}
        accentColor={draft.accentColor}
        stampShape={draft.stampShape}
        logoUrl={logoUrl}
        memberName={tr ? 'Ayşe' : 'Alex'}
        code="KX7 M42"
        locale={locale}
      />
    ),
    [draft, locale, logoUrl, restaurantName, tr],
  );

  // ── sections ──────────────────────────────────────────────────────────

  const templatePicker = (
    <div className="grid gap-2 sm:grid-cols-2">
      {LOYALTY_TEMPLATES.map((t) => {
        const Icon = TEMPLATE_ICON[t.key];
        const active = draft.template === t.key;
        return (
          <WizardChoice
            key={t.key}
            onClick={() => setDraft({ ...draftFromTemplate(t.key, locale), accentColor: draft.accentColor })}
            aria-pressed={active}
            selected={active}
            layout="row-start"
            icon={<Icon size={17} strokeWidth={1.8} />}
            title={t.label[locale]}
            description={`${t.kind === 'stamps' ? (tr ? 'Damga kartı' : 'Stamp card') : tr ? 'Puan kartı' : 'Points card'}: ${t.hint[locale]}`}
          />
        );
      })}
    </div>
  );

  const kindSwitch = (
    <Field label={tr ? 'Kart türü' : 'Card type'} hint={kindLocked ? (tr ? 'Üyeler olduğu için kart türü değiştirilemez.' : 'The type is fixed once the card has members.') : undefined}>
      <div className="inline-flex max-w-full gap-1 rounded-full bg-pn-canvas p-1" role="radiogroup" aria-label={tr ? 'Kart türü' : 'Card type'}>
        {(['stamps', 'points'] as LoyaltyKind[]).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={draft.kind === k}
            disabled={kindLocked && draft.kind !== k}
            onClick={() =>
              setDraft((d) => ({
                ...d,
                kind: k,
                ...(k === 'points' && d.pointsPerVisit === 0 && d.pointsPerSpend === 0 ? { pointsPerVisit: 10 } : {}),
                rewards: d.rewards.map((r) => ({ ...r, cost: k === 'stamps' ? Math.min(r.cost, L.stampCostMax) : r.cost })),
                welcomeBonus: k === 'stamps' ? Math.min(d.welcomeBonus, L.welcomeBonusMaxStamps) : d.welcomeBonus,
              }))
            }
            className={`min-h-[40px] rounded-full px-4 text-[14px] font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent disabled:opacity-40 ${
              draft.kind === k ? 'bg-pn-accent text-white' : 'text-pn-ink hover:bg-[#EDEDED]'
            }`}
          >
            {k === 'stamps' ? (tr ? 'Damga kartı' : 'Stamp card') : tr ? 'Puan kartı' : 'Points card'}
          </button>
        ))}
      </div>
    </Field>
  );

  const colorField = (
    <Field label={tr ? 'Kart rengi' : 'Card colour'}>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={tr ? 'Kart rengi' : 'Card colour'}>
        {SWATCHES.map((c) => {
          const on = (draft.accentColor ?? '#0A0A0A') === c.value;
          return (
            <button
              key={c.value}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={c.name[locale]}
              title={c.name[locale]}
              onClick={() => set('accentColor', c.value === '#0A0A0A' ? null : c.value)}
              className={`h-11 w-11 rounded-full border-[3px] transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-2 sm:h-9 sm:w-9 ${
                on ? 'border-white shadow-[0_0_0_2px_var(--color-pn-accent)] max-sm:border-[#F6F6F6]' : 'border-transparent shadow-[inset_0_0_0_1px_rgba(17,17,16,0.12)]'
              }`}
              style={{ background: c.value, backgroundClip: 'padding-box' }}
            />
          );
        })}
      </div>
    </Field>
  );

  const shapeField = (
    <Field
      label={tr ? 'Damganın şekli' : 'Stamp shape'}
      hint={logoUrl ? undefined : tr ? 'Müşteri paneline logonuzu ekleyince damga olarak onu da seçebilirsiniz.' : 'Once your logo is on the customer page, it can be the stamp too.'}
    >
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={tr ? 'Damganın şekli' : 'Stamp shape'}>
        {LOYALTY_STAMP_SHAPES.filter((shape) => shape !== 'logo' || logoUrl).map((shape) => {
          const on = draft.stampShape === shape;
          return (
            <button
              key={shape}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={STAMP_SHAPE_LABELS[shape][locale]}
              title={STAMP_SHAPE_LABELS[shape][locale]}
              onClick={() => set('stampShape', shape)}
              className={`grid h-12 w-12 place-items-center rounded-full text-[22px] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-2 ${
                on ? 'bg-pn-accent text-white' : 'bg-pn-canvas text-pn-ink hover:bg-[#EDEDED]'
              } ${shape === 'logo' ? 'p-2' : ''}`}
            >
              <StampGlyph shape={shape} logoUrl={logoUrl} inked={on} />
            </button>
          );
        })}
      </div>
    </Field>
  );

  const rulesSection = (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tr ? 'Kartın adı' : 'Card name'} htmlFor="loyalty-name" required>
          <input
            id="loyalty-name"
            value={draft.name}
            maxLength={L.nameMax}
            onChange={(e) => set('name', e.target.value)}
            className="bz-input w-full"
            placeholder={tr ? 'Kahve kartı' : 'Coffee card'}
          />
        </Field>
        {kindSwitch}
      </div>

      {colorField}

      {draft.kind === 'stamps' && shapeField}

      {draft.kind === 'points' && (
        <div className="rounded-[18px] bg-pn-canvas p-4">
          <p className="text-[14px] font-medium text-pn-ink">{tr ? 'Puan nasıl kazanılır?' : 'How points are earned'}</p>
          <p className="mt-0.5 text-[13px] text-pn-muted">
            {tr ? 'Birini ya da ikisini kullanın; kullanmadığınıza 0 yazın.' : 'Use one or both; write 0 for the one you skip.'}
          </p>
          {/* Two sentences with the numbers inside them: the rule reads as it will be applied. */}
          <div className="mt-3 space-y-2.5 text-[14px] text-pn-ink">
            <div className="flex flex-wrap items-center gap-2">
              <span>{tr ? 'Her ziyarette' : 'Every visit earns'}</span>
              <NumberInput value={draft.pointsPerVisit} min={0} max={L.pointsPerVisitMax} onChange={(n) => set('pointsPerVisit', n)} ariaLabel={tr ? 'Ziyaret başına puan' : 'Points per visit'} />
              <span>{tr ? 'puan' : 'points'}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span>{tr ? 'Her' : 'Every'}</span>
              <NumberInput value={draft.spendStep} min={0} max={L.spendStepMax} onChange={(n) => set('spendStep', n)} ariaLabel={tr ? 'Harcama adımı (TL)' : 'Spend step (TL)'} />
              <span>{tr ? 'TL harcamaya' : 'TL spent earns'}</span>
              <NumberInput value={draft.pointsPerSpend} min={0} max={L.pointsPerSpendMax} onChange={(n) => set('pointsPerSpend', n)} ariaLabel={tr ? 'Harcama başına puan' : 'Points per spend step'} />
              <span>{tr ? 'puan' : 'points'}</span>
            </div>
          </div>
        </div>
      )}

      <div>
        <p className="text-[14px] font-medium text-pn-ink">{tr ? 'Ödüller' : 'Rewards'}</p>
        <p className="mt-0.5 text-[13px] text-pn-muted">
          {tr ? `Ödülün adını ve kaç ${unit} istediğini yazın.` : `Name the reward and how many ${unit} it takes.`}
        </p>
        <ul className="mt-2 space-y-2">
          {draft.rewards.map((r, i) => (
            <li key={r.id ?? `new-${i}`} className="flex flex-col gap-2 rounded-[16px] bg-pn-canvas p-2.5 sm:flex-row sm:items-center">
              <input
                value={r.title}
                maxLength={L.rewardTitleMax}
                onChange={(e) => set('rewards', draft.rewards.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
                className="bz-input min-w-0 flex-1"
                placeholder={tr ? 'Ücretsiz kahve' : 'Free coffee'}
                aria-label={tr ? `${i + 1}. ödülün adı` : `Reward ${i + 1} name`}
              />
              <div className="flex items-center gap-2">
                <NumberInput
                  value={r.cost}
                  min={1}
                  max={stampMax ? L.stampCostMax : L.pointCostMax}
                  onChange={(n) => set('rewards', draft.rewards.map((x, j) => (j === i ? { ...x, cost: n } : x)))}
                  suffix={unit}
                  ariaLabel={tr ? `${i + 1}. ödülün bedeli` : `Reward ${i + 1} cost`}
                />
                <APSwitch
                  size="sm"
                  checked={r.isActive}
                  onChange={(v) => set('rewards', draft.rewards.map((x, j) => (j === i ? { ...x, isActive: v } : x)))}
                  ariaLabel={tr ? 'Ödül açık' : 'Reward active'}
                />
                <button
                  type="button"
                  onClick={() => set('rewards', draft.rewards.filter((_, j) => j !== i))}
                  disabled={draft.rewards.length <= 1}
                  className="bz-btn-icon disabled:opacity-30"
                  aria-label={tr ? 'Ödülü sil' : 'Remove reward'}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </li>
          ))}
        </ul>
        {draft.rewards.length < L.rewardsMax && (
          <button
            type="button"
            onClick={() => set('rewards', [...draft.rewards, { title: '', description: '', cost: stampMax ? 10 : 200, isActive: true }])}
            className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full border border-dashed border-pn-line-strong px-5 text-[14px] font-medium text-pn-ink transition-colors hover:border-pn-accent hover:bg-pn-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
          >
            <Plus size={15} /> {tr ? 'Ödül ekle' : 'Add reward'}
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={tr ? 'Katılınca hediye' : 'Welcome bonus'}
          hint={tr ? `Kartını açan müşteriye hemen verilen ${unit}. 0 yazarsanız hediye yok.` : `${stampMax ? 'Stamps' : 'Points'} a customer gets for joining. 0 means none.`}
        >
          <NumberInput
            value={draft.welcomeBonus}
            min={0}
            max={stampMax ? L.welcomeBonusMaxStamps : L.welcomeBonusMaxPoints}
            onChange={(n) => set('welcomeBonus', n)}
            suffix={unit}
          />
        </Field>
        <Field
          label={tr ? 'İki ziyaret arası bekleme' : 'Wait between visits'}
          hint={tr ? 'Bir ziyaret iki kez sayılmasın diye. Gerekirse kasada onaylayıp geçersiniz.' : 'So one visit is not counted twice. Staff can override it at the counter.'}
        >
          <PulseSelect
            value={String(draft.visitCooldownMinutes)}
            onChange={(v) => set('visitCooldownMinutes', Number(v))}
            ariaLabel={tr ? 'Bekleme süresi' : 'Cooldown'}
            options={[0, 30, 60, 120, 240, 720, 1440].map((m) => ({
              value: String(m),
              label:
                m === 0
                  ? tr
                    ? 'Bekleme yok'
                    : 'No wait'
                  : m < 60
                    ? tr
                      ? `${m} dakika`
                      : `${m} minutes`
                    : tr
                      ? `${m / 60} saat`
                      : `${m / 60} ${m === 60 ? 'hour' : 'hours'}`,
            }))}
          />
        </Field>
      </div>

      <details className="group rounded-[18px] bg-pn-canvas p-4">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-medium text-pn-ink">{tr ? 'Daha fazla ayar' : 'More options'}</span>
            <span className="mt-0.5 block text-[13px] text-pn-muted">
              {tr ? 'Bakiye süresi, doğum günü hediyesi, seviyeler ve koşullar.' : 'Balance expiry, birthday gift, tiers and terms.'}
            </span>
          </span>
          <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-pn-muted transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-4 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tr ? 'Bakiye süresi' : 'Balance expiry'} hint={tr ? 'Son ziyaretten sonra bu süre geçerse bakiye sıfırlanır.' : 'The balance resets after this long without a visit.'}>
              <PulseSelect
                value={String(draft.expiryDays ?? 0)}
                onChange={(v) => set('expiryDays', Number(v) || null)}
                ariaLabel={tr ? 'Bakiye süresi' : 'Balance expiry'}
                options={[0, 90, 180, 365, 730].map((d) => ({
                  value: String(d),
                  label: d === 0 ? (tr ? 'Süresiz' : 'Never') : tr ? `${d} gün` : `${d} days`,
                }))}
              />
            </Field>
            <Field label={tr ? 'Doğum günü hediyesi' : 'Birthday gift'} hint={tr ? 'Doğum gününü yazan üyeye, doğduğu ay içinde yılda bir kez.' : 'Once a year in the member’s birth month (if they gave it).'}>
              <input
                value={draft.birthdayReward}
                maxLength={L.birthdayRewardMax}
                onChange={(e) => set('birthdayReward', e.target.value)}
                className="bz-input w-full"
                placeholder={tr ? 'Boş bırakırsanız kapalı' : 'Empty = off'}
              />
            </Field>
          </div>

          <div>
            <p className="text-[14px] font-medium text-pn-ink">{tr ? 'Seviyeler (en çok 3)' : 'Tiers (up to 3)'}</p>
            <p className="mt-0.5 text-[13px] text-pn-muted">
              {tr ? 'Ziyaret sayısına göre; ayrıcalığı kasada siz uygularsınız.' : 'By visit count; staff applies the perk.'}
            </p>
            <ul className="mt-2 space-y-2">
              {draft.tiers.map((t, i) => (
                <li key={i} className="grid gap-2 rounded-[16px] bg-white p-2.5 max-sm:bg-pn-canvas sm:grid-cols-[1fr_auto_2fr_auto] sm:items-center">
                  <input value={t.name} maxLength={L.tierNameMax} onChange={(e) => set('tiers', draft.tiers.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} className="bz-input" placeholder={tr ? 'Gümüş' : 'Silver'} aria-label={tr ? 'Seviye adı' : 'Tier name'} />
                  <NumberInput value={t.minVisits} min={1} max={L.tierMinVisitsMax} onChange={(n) => set('tiers', draft.tiers.map((x, j) => (j === i ? { ...x, minVisits: n } : x)))} suffix={tr ? 'ziyaret' : 'visits'} ariaLabel={tr ? 'Gereken ziyaret' : 'Visits needed'} />
                  <input value={t.perk} maxLength={L.tierPerkMax} onChange={(e) => set('tiers', draft.tiers.map((x, j) => (j === i ? { ...x, perk: e.target.value } : x)))} className="bz-input" placeholder={tr ? 'Her ziyarette ücretsiz içecek' : 'A free drink every visit'} aria-label={tr ? 'Ayrıcalık' : 'Perk'} />
                  <button type="button" onClick={() => set('tiers', draft.tiers.filter((_, j) => j !== i))} className="bz-btn-icon" aria-label={tr ? 'Seviyeyi sil' : 'Remove tier'}>
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
            {draft.tiers.length < L.tiersMax && (
              <button
                type="button"
                onClick={() => set('tiers', [...draft.tiers, { name: '', minVisits: (draft.tiers.at(-1)?.minVisits ?? 5) + 5, perk: '' }])}
                className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full border border-dashed border-pn-line-strong px-5 text-[14px] font-medium text-pn-ink transition-colors hover:border-pn-accent hover:bg-pn-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
              >
                <Plus size={15} /> {tr ? 'Seviye ekle' : 'Add tier'}
              </button>
            )}
          </div>

          <Field label={tr ? 'Koşullar (müşteri kartında görünür)' : 'Terms (shown on the card)'}>
            <textarea
              value={draft.terms}
              maxLength={L.termsMax}
              onChange={(e) => set('terms', e.target.value)}
              rows={3}
              className="bz-input w-full"
              placeholder={tr ? 'Örn. Ödüller nakde çevrilmez. Kampanyalarla birleştirilmez.' : 'E.g. Rewards cannot be exchanged for cash.'}
            />
          </Field>
        </div>
      </details>

      <AlertBanner kind="info">
        {tr
          ? 'Kart yalnız ziyaret ve alışverişle dolar. Yorum ya da puan karşılığında damga vermeyin; Google kuralları buna izin vermez.'
          : 'The card fills only with visits and purchases. Never give stamps for a review or a rating. Google does not allow it.'}
      </AlertBanner>
    </div>
  );

  const summaryLines = [
    earnRuleLine(draft, locale),
    ...draft.rewards.filter((r) => r.isActive && r.title.trim()).map((r) => rewardRuleLine(draft.kind, r, locale)),
    ...(draft.welcomeBonus > 0
      ? [tr ? `Katılınca ${draft.welcomeBonus} ${draft.kind === 'stamps' ? 'damga' : 'puan'} hediye` : `Welcome bonus: ${draft.welcomeBonus}`]
      : []),
    // "Doğum gününüzde tatlı ikramı" already says when; a bare "Tatlı ikramı" gets the label.
    ...(draft.birthdayReward.trim()
      ? [/doğum|birthday/i.test(draft.birthdayReward) ? draft.birthdayReward.trim() : `${tr ? 'Doğum günü' : 'Birthday'}: ${draft.birthdayReward.trim()}`]
      : []),
    ...draft.tiers
      .filter((t) => t.name.trim())
      .map((t) =>
        tr
          ? `${t.name} (${t.minVisits}. ziyaretten sonra)${t.perk ? `: ${t.perk}` : ''}`
          : `${t.name} (from visit ${t.minVisits})${t.perk ? `: ${t.perk}` : ''}`,
      ),
  ];
  const summary = (
    <ul className="space-y-2">
      {summaryLines.map((line, i) => (
        <li key={i} className="flex items-start gap-2.5 text-[14px] leading-5 text-pn-ink">
          <Check size={15} strokeWidth={2.2} aria-hidden="true" className="mt-0.5 shrink-0 text-pn-muted" />
          <span className="min-w-0">{line}</span>
        </li>
      ))}
    </ul>
  );

  const publishing = mode === 'wizard' && step === 2;
  const previewColumn = (
    <aside className="space-y-2.5 lg:sticky lg:top-4">
      <div className="bz-card p-5">
        <p className="mb-3 text-[14px] font-medium text-pn-ink">{tr ? 'Müşterinin göreceği kart' : 'What the customer sees'}</p>
        {preview}
      </div>
      {!publishing && (
        <div className="bz-card p-5">
          <p className="mb-3 text-[14px] font-medium text-pn-ink">{tr ? 'Kartın kuralları' : 'Card rules'}</p>
          {summary}
        </div>
      )}
    </aside>
  );

  if (!canManage) {
    return (
      <AlertBanner kind="info">
        {tr ? 'Programı yalnız işletme sahibi ya da yönetici düzenleyebilir.' : 'Only the owner or a manager can edit the programme.'}
      </AlertBanner>
    );
  }

  if (mode === 'wizard') {
    const steps = [
      { label: tr ? 'Kart türü' : 'Card type', short: tr ? 'Tür' : 'Type' },
      { label: tr ? 'Kurallar ve ödüller' : 'Rules and rewards', short: tr ? 'Kurallar' : 'Rules' },
      { label: tr ? 'Önizle ve yayınla' : 'Preview and publish', short: tr ? 'Yayınla' : 'Publish' },
    ];
    const panelCopy = [
      {
        title: tr ? 'Kart türünü seçin' : 'Pick the card type',
        description: tr
          ? 'İşinize en yakın olanla başlayın, sonraki adımda her şeyini değiştirebilirsiniz.'
          : 'Start with the one closest to your business; you can change all of it in the next step.',
      },
      {
        title: tr ? 'Kurallar ve ödüller' : 'Rules and rewards',
        description: tr ? 'Yazdıklarınız kartta hemen görünür.' : 'The card updates as you type.',
      },
      {
        title: tr ? 'Kartınız böyle çalışacak' : 'This is how your card works',
        description: tr
          ? `Yayına alınca müşteriler kasadaki QR ile kartını açar, siz de Kasa ekranından ${unit} verirsiniz.`
          : `Once published, customers open their card with the QR at the counter and you give ${unit} from the Counter screen.`,
      },
    ][step];
    return (
      <div className="space-y-4 sm:space-y-5">
        <WizardSteps
          steps={steps}
          current={step}
          canSelect={(i) => i < step || (i === step + 1 && !stepProblem(step))}
          onSelect={(i) => setStep(i)}
          ariaLabel={tr ? 'Kurulum adımları' : 'Setup steps'}
          locale={tr ? 'tr' : 'en'}
        />
        {step === 0 && intro}
        <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <WizardPanel title={panelCopy.title} description={panelCopy.description} className="min-w-0">
            <div hidden={step !== 0}>{templatePicker}</div>
            <div hidden={step !== 1}>{rulesSection}</div>
            <div hidden={step !== 2} className="space-y-5">
              <div className="rounded-[18px] bg-pn-canvas p-4 sm:p-5">{summary}</div>
              <p className="text-[13px] leading-[1.55] text-pn-muted">
                {tr ? 'Yayına alarak ' : 'By publishing you accept the '}
                <a href={`/${locale}/sadakat-isletme-eki`} target="_blank" rel="noopener" className="font-medium text-pn-ink underline underline-offset-2">
                  {tr ? 'Sadakat programı işletme ekini' : 'loyalty programme business addendum'}
                </a>
                {tr
                  ? ' kabul edersiniz: üye bilgilerinin veri sorumlusu işletmenizdir; yorum ya da puan karşılığı damga verilmez.'
                  : ': your business is the data controller of member data; no stamps for reviews or ratings.'}
              </p>
            </div>
            {error && (
              <div className="mt-4">
                <AlertBanner kind="danger" onDismiss={() => setError(null)}>
                  {error}
                </AlertBanner>
              </div>
            )}
          </WizardPanel>
          <div className="hidden lg:block">{previewColumn}</div>
          {step > 0 && (
            <div className="bz-card p-5 lg:hidden">
              <p className="mb-3 text-[14px] font-medium text-pn-ink">{tr ? 'Müşterinin göreceği kart' : 'What the customer sees'}</p>
              {preview}
            </div>
          )}
        </div>
        <WizardFooter>
          {/* The first step has nothing to go back to (the page is a menu entry). */}
          {step > 0 ? (
            <button
              type="button"
              className={`${WIZARD_BACK_CLASS} sm:mr-auto`}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              <ArrowLeft size={15} aria-hidden="true" />
              {tr ? 'Geri' : 'Back'}
            </button>
          ) : (
            <span className="mr-auto max-sm:hidden" />
          )}
          {step < 2 ? (
            <button
              type="button"
              className={WIZARD_NEXT_CLASS}
              onClick={() => {
                const p = stepProblem(step);
                if (p) setError(p);
                else {
                  setError(null);
                  setStep((s) => s + 1);
                }
              }}
            >
              {tr ? 'İleri' : 'Next'}
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          ) : (
            <>
              <button type="button" className={WIZARD_BACK_CLASS} disabled={saving !== null} onClick={() => void save('draft')}>
                {saving === 'draft' && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
                {tr ? 'Taslak olarak kaydet' : 'Save as draft'}
              </button>
              <button
                type="button"
                className={`${WIZARD_NEXT_CLASS} max-sm:basis-full`}
                disabled={saving !== null}
                onClick={() => void save('publish')}
              >
                {saving === 'publish' ? (
                  <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Send size={15} aria-hidden="true" />
                )}
                {tr ? 'Kartı yayına al' : 'Publish the card'}
              </button>
            </>
          )}
        </WizardFooter>
      </div>
    );
  }

  return (
    <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <div className="bz-card min-w-0 p-5 sm:p-7">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[20px] font-medium leading-[26px] tracking-[-0.015em] text-pn-ink">{tr ? 'Program ayarları' : 'Programme settings'}</h2>
            <p className="mt-1 text-[14px] text-pn-muted">
              {tr ? 'Değişiklikler kaydedince müşterinin kartında hemen görünür.' : 'Changes show on customer cards as soon as you save.'}
            </p>
          </div>
          <APSwitch
            checked={draft.isActive}
            onChange={(v) => set('isActive', v)}
            label={draft.isActive ? (tr ? 'Yayında' : 'Live') : tr ? 'Duraklatıldı' : 'Paused'}
            sublabel={tr ? 'Kapalıyken katılım ve kasa işlemleri durur' : 'Paused: no joining, no counter actions'}
          />
        </div>
        {rulesSection}
        {error && (
          <div className="mt-4">
            <AlertBanner kind="danger" onDismiss={() => setError(null)}>
              {error}
            </AlertBanner>
          </div>
        )}
        {notice && (
          <div className="mt-4">
            <AlertBanner kind="success" onDismiss={() => setNotice(null)}>
              {notice}
            </AlertBanner>
          </div>
        )}
        <div className="mt-6 flex justify-end border-t border-pn-line pt-4">
          <button type="button" className={`${WIZARD_NEXT_CLASS} max-sm:w-full`} disabled={saving !== null} onClick={() => void save('save')}>
            {saving === 'save' && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
            {tr ? 'Kaydet' : 'Save'}
          </button>
        </div>
      </div>
      {previewColumn}
    </div>
  );
}
