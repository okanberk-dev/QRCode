'use client';

// The fields of a loyalty programme (§60), shared by the setup wizard and the
// "Program" tab: the rule written as sentences with the numbers inside them,
// the look of the card, and the settings that stay folded with their value.
import { useEffect, useId, useState, type ReactNode } from 'react';
import { MoreHorizontal, Plus, Trash2 } from 'lucide-react';
import { Field, PulseMenu, PulseMenuItem, PulseSelect, Segmented } from '@/components/ui';
import LoyaltyCardFace from '@/components/loyalty/LoyaltyCardFace';
import StampGlyph from '@/components/loyalty/StampGlyph';
import {
  LOYALTY_LIMITS as L,
  LOYALTY_STAMP_SHAPES,
  LOYALTY_TEMPLATES,
  STAMP_SHAPE_LABELS,
  type LoyaltyKind,
  type LoyaltyTemplate,
} from '@/lib/loyalty';
import {
  COOLDOWN_CHOICES,
  EXPIRY_CHOICES,
  cooldownLabel,
  expiryLabel,
  tiersLabel,
  welcomeLabel,
  type ProgramProblems,
} from '@/lib/loyalty-rule';
import Fold from '../../surveys/_components/Fold';
import type { ProgramDraft } from './loyalty-client';

type Locale = 'tr' | 'en';
export type SetDraft = (patch: Partial<ProgramDraft>) => void;

/** Colours of the printed card; the business picks one. */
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

export function draftFromTemplate(key: LoyaltyTemplate['key'], locale: Locale): ProgramDraft {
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

/** A label over something that is not one input (a `<label>` would press its first button). */
export function Labelled({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="mb-2 text-[14px] font-medium leading-[1.3] text-pn-ink">
        {label}
      </p>
      {children}
      {hint && <p className="mt-2 text-[13px] leading-[1.45] text-pn-muted">{hint}</p>}
    </div>
  );
}

/** A whole number. It may be empty while somebody types; leaving it puts the last good number back. */
export function NumberInput({
  value,
  onChange,
  min,
  max,
  label,
  id,
  className = 'w-20',
}: {
  value: number;
  onChange: (n: number) => void;
  min: number;
  max: number;
  label?: string;
  id?: string;
  className?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText((now) => (Number.parseInt(now, 10) === value ? now : String(value))), [value]);
  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={text}
      aria-label={label}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, '').slice(0, String(max).length);
        const n = Number.parseInt(digits, 10);
        if (Number.isFinite(n) && n >= min) {
          const good = Math.min(max, n);
          setText(String(good));
          onChange(good);
        } else setText(digits);
      }}
      onBlur={() => setText(String(value))}
      className={`bz-input scroll-mb-32 scroll-mt-28 !px-3 text-center tabular-nums ${className}`}
    />
  );
}

// ─── the rule ─────────────────────────────────────────────────────────────

function switchKind(d: ProgramDraft, kind: LoyaltyKind): Partial<ProgramDraft> {
  return {
    kind,
    ...(kind === 'points' && d.pointsPerVisit === 0 && d.pointsPerSpend === 0 ? { pointsPerVisit: 10 } : {}),
    rewards: d.rewards.map((r) => ({ ...r, cost: kind === 'stamps' ? Math.min(r.cost, L.stampCostMax) : r.cost })),
    welcomeBonus: kind === 'stamps' ? Math.min(d.welcomeBonus, L.welcomeBonusMaxStamps) : d.welcomeBonus,
  };
}

/** What a visit earns and what it buys, as sentences to fill in. */
export function RuleFields({
  locale,
  draft,
  set,
  kindLocked = false,
  problems,
}: {
  locale: Locale;
  draft: ProgramDraft;
  set: SetDraft;
  /** Members already exist: the card type can no longer change. */
  kindLocked?: boolean;
  /** Shown once somebody tried to go on. */
  problems: ProgramProblems | null;
}) {
  const tr = locale === 'tr';
  const stamps = draft.kind === 'stamps';
  const word = 'text-[15px] text-pn-ink';
  const setReward = (index: number, patch: Partial<ProgramDraft['rewards'][number]>) =>
    set({ rewards: draft.rewards.map((r, i) => (i === index ? { ...r, ...patch } : r)) });

  return (
    <div className="space-y-6">
      {!kindLocked && (
        <Segmented
          fill
          ariaLabel={tr ? 'Kart türü' : 'Card type'}
          value={draft.kind}
          onChange={(kind) => set(switchKind(draft, kind))}
          items={[
            { id: 'stamps', label: tr ? 'Damga kartı' : 'Stamp card' },
            { id: 'points', label: tr ? 'Puan kartı' : 'Points card' },
          ]}
        />
      )}

      {/* A stamp card earns one way only; the sentence above says it. */}
      {!stamps && (
        <Labelled label={tr ? 'Nasıl kazanılır' : 'How it is earned'} hint={tr ? 'Kullanmadığınıza 0 yazın.' : 'Write 0 for the one you do not use.'}>
          <div className="space-y-3">
            <p className={`flex flex-wrap items-center gap-2 ${word}`}>
              {tr ? 'Her ziyarete' : 'Every visit earns'}
              <NumberInput id="rule-visit" value={draft.pointsPerVisit} min={0} max={L.pointsPerVisitMax} onChange={(n) => set({ pointsPerVisit: n })} label={tr ? 'Ziyaret başına puan' : 'Points per visit'} />
              {tr ? 'puan' : 'points'}
            </p>
            <p className={`flex flex-wrap items-center gap-2 ${word}`}>
              {tr ? 'Her' : 'Every'}
              <NumberInput value={draft.spendStep} min={0} max={L.spendStepMax} onChange={(n) => set({ spendStep: n })} label={tr ? 'Kaç TL harcamaya' : 'For how much spending (TL)'} className="w-16" />
              {tr ? 'TL harcamaya' : 'TL spent earns'}
              <NumberInput value={draft.pointsPerSpend} min={0} max={L.pointsPerSpendMax} onChange={(n) => set({ pointsPerSpend: n })} label={tr ? 'Harcama başına puan' : 'Points for that spending'} className="w-16" />
              {tr ? 'puan' : 'points'}
            </p>
          </div>
          {problems?.earn && (
            <p role="alert" className="mt-2 text-[13px] text-pn-negative">
              {problems.earn}
            </p>
          )}
        </Labelled>
      )}

      <Labelled label={tr ? 'Ödüller' : 'Rewards'}>
        <ul className="pn-list -mt-1">
          {draft.rewards.map((r, i) => (
            <li key={r.id ?? `new-${i}`} className="py-3">
              <div className="flex flex-wrap items-center gap-2">
                <NumberInput
                  value={r.cost}
                  min={1}
                  max={stamps ? L.stampCostMax : L.pointCostMax}
                  onChange={(cost) => setReward(i, { cost })}
                  label={tr ? `${i + 1}. ödül kaç ${stamps ? 'damga' : 'puan'}` : `Reward ${i + 1}: how many ${stamps ? 'stamps' : 'points'}`}
                />
                <span className={word}>{stamps ? (tr ? 'damgaya' : 'stamps:') : tr ? 'puana' : 'points:'}</span>
                {!r.isActive && <span className="text-[13px] text-pn-muted">{tr ? 'Kapalı' : 'Off'}</span>}
                {/* The title stands in the sentence; on a phone it takes its own line. */}
                <input
                  id={`rule-reward-${i}`}
                  value={r.title}
                  maxLength={L.rewardTitleMax}
                  onChange={(e) => setReward(i, { title: e.target.value })}
                  className={`bz-input order-last min-w-0 scroll-mb-32 scroll-mt-28 basis-full sm:order-none sm:flex-1 sm:basis-0 ${r.isActive ? '' : 'text-pn-muted'}`}
                  placeholder={tr ? 'Ücretsiz kahve' : 'Free coffee'}
                  aria-label={tr ? `${i + 1}. ödülün adı` : `Reward ${i + 1}: name`}
                  aria-invalid={problems?.rewards[i] ? true : undefined}
                  aria-describedby={problems?.rewards[i] ? `rule-reward-${i}-error` : undefined}
                  autoComplete="off"
                />
                <PulseMenu
                  trigger={
                    <button type="button" className="pn-quiet-btn -mr-2.5 ml-auto" aria-label={tr ? `${i + 1}. ödül için diğer işlemler` : `More for reward ${i + 1}`}>
                      <MoreHorizontal size={19} aria-hidden="true" />
                    </button>
                  }
                >
                  <PulseMenuItem onSelect={() => setReward(i, { isActive: !r.isActive })}>
                    {r.isActive ? (tr ? 'Ödülü kapat' : 'Turn the reward off') : tr ? 'Ödülü aç' : 'Turn the reward on'}
                  </PulseMenuItem>
                  <PulseMenuItem danger disabled={draft.rewards.length <= 1} onSelect={() => set({ rewards: draft.rewards.filter((_, j) => j !== i) })}>
                    {tr ? 'Ödülü sil' : 'Delete the reward'}
                  </PulseMenuItem>
                </PulseMenu>
              </div>
              {problems?.rewards[i] && (
                <p id={`rule-reward-${i}-error`} role="alert" className="mt-2 text-[13px] text-pn-negative">
                  {problems.rewards[i]}
                </p>
              )}
            </li>
          ))}
        </ul>
        {problems?.noReward && (
          <p role="alert" className="mt-1 text-[13px] text-pn-negative">
            {problems.noReward}
          </p>
        )}
        {draft.rewards.length < L.rewardsMax && (
          <button
            type="button"
            className="bz-btn mt-2"
            onClick={() => {
              const top = Math.max(0, ...draft.rewards.map((r) => r.cost));
              set({ rewards: [...draft.rewards, { title: '', description: '', cost: stamps ? Math.min(L.stampCostMax, top + 5) : top * 2 || 100, isActive: true }] });
              window.requestAnimationFrame(() => document.getElementById(`rule-reward-${draft.rewards.length}`)?.focus());
            }}
          >
            <Plus size={16} aria-hidden="true" />
            {tr ? 'Ödül ekle' : 'Add a reward'}
          </button>
        )}
        <p className="mt-4 text-[13px] leading-[1.5] text-pn-muted">
          {kindLocked &&
            (tr
              ? `Bu bir ${stamps ? 'damga' : 'puan'} kartı; üyeleriniz olduğu için türü değişmez. `
              : `This is a ${stamps ? 'stamp' : 'points'} card; its type stays because it has members. `)}
          {tr
            ? `Kart yalnız ziyaret ve alışverişle dolar. Google, yorum karşılığında ${stamps ? 'damga' : 'puan'} vermeye izin vermez.`
            : `The card fills with visits and purchases only. Google does not allow ${stamps ? 'stamps' : 'points'} in return for a review.`}
        </p>
      </Labelled>
    </div>
  );
}

/** Focus the first thing that is missing in the rule. */
export function focusRuleProblem(p: ProgramProblems): void {
  const first = Object.keys(p.rewards)[0];
  document.getElementById(p.earn ? 'rule-visit' : `rule-reward-${first ?? 0}`)?.focus();
}

// ─── the look ─────────────────────────────────────────────────────────────

export function LookFields({
  locale,
  draft,
  set,
  logoUrl,
  problems,
}: {
  locale: Locale;
  draft: ProgramDraft;
  set: SetDraft;
  logoUrl: string | null;
  problems: ProgramProblems | null;
}) {
  const tr = locale === 'tr';
  // A colour picked before this list, or elsewhere, stays on offer.
  const current = draft.accentColor ?? '#0A0A0A';
  return (
    <div className="space-y-6">
      <Field label={tr ? 'Kartın adı' : 'Name of the card'} htmlFor="loyalty-name" error={problems?.name}>
        <input
          id="loyalty-name"
          value={draft.name}
          maxLength={L.nameMax}
          onChange={(e) => set({ name: e.target.value })}
          className="bz-input w-full max-w-[420px] scroll-mb-32 scroll-mt-28"
          placeholder={tr ? 'Kahve kartı' : 'Coffee card'}
          autoComplete="off"
        />
      </Field>

      <Labelled label={tr ? 'Rengi' : 'Colour'}>
        <div className="-m-1 flex flex-wrap" role="radiogroup" aria-label={tr ? 'Kartın rengi' : 'Colour of the card'}>
          {(SWATCHES.some((c) => c.value === current) ? SWATCHES : [{ value: current, name: { tr: 'Şimdiki renk', en: 'Current colour' } }, ...SWATCHES]).map((c) => {
            const on = current === c.value;
            return (
              <button
                key={c.value}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={c.name[locale]}
                title={c.name[locale]}
                onClick={() => set({ accentColor: c.value === '#0A0A0A' ? null : c.value })}
                className="flex h-12 w-12 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
              >
                <span
                  aria-hidden="true"
                  className={`block h-9 w-9 rounded-full shadow-[inset_0_0_0_1px_rgba(17,17,16,0.12)] ${on ? 'outline outline-2 outline-offset-2 outline-pn-ink' : ''}`}
                  style={{ background: c.value }}
                />
              </button>
            );
          })}
        </div>
      </Labelled>

      {draft.kind === 'stamps' && (
        <Labelled
          label={tr ? 'Damgası' : 'Stamp'}
          hint={logoUrl ? undefined : tr ? 'Müşteri paneline logonuzu ekleyince damga olarak onu da seçebilirsiniz.' : 'Once your logo is on the customer page, it can be the stamp too.'}
        >
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={tr ? 'Damganın şekli' : 'Shape of the stamp'}>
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
                  onClick={() => set({ stampShape: shape })}
                  className={`grid h-12 w-12 place-items-center rounded-full text-[22px] text-pn-ink transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-2 ${
                    on ? 'outline outline-2 -outline-offset-2 outline-pn-ink' : 'text-pn-muted hover:text-pn-ink'
                  } ${shape === 'logo' ? 'p-2' : ''}`}
                >
                  <StampGlyph shape={shape} logoUrl={logoUrl} />
                </button>
              );
            })}
          </div>
        </Labelled>
      )}
    </div>
  );
}

export function CardPreview({ locale, draft, businessName, logoUrl }: { locale: Locale; draft: ProgramDraft; businessName: string; logoUrl: string | null }) {
  const tr = locale === 'tr';
  return (
    <LoyaltyCardFace
      businessName={businessName}
      programName={draft.name.trim() || (tr ? 'Sadakat kartı' : 'Loyalty card')}
      kind={draft.kind}
      balance={Math.max(draft.welcomeBonus, draft.kind === 'stamps' ? 3 : 120)}
      rewards={draft.rewards.filter((r) => r.title.trim())}
      accentColor={draft.accentColor}
      stampShape={draft.stampShape}
      logoUrl={logoUrl}
      memberName={tr ? 'Ayşe' : 'Alex'}
      code="KX7M42"
      locale={locale}
    />
  );
}

// ─── folded settings ──────────────────────────────────────────────────────

const Hint = ({ children }: { children: ReactNode }) => <p className="mt-2 text-[13px] leading-[1.45] text-pn-muted">{children}</p>;

/** Rarely changed; each line says what it is set to without being opened. */
export function DetailFields({ locale, draft, set }: { locale: Locale; draft: ProgramDraft; set: SetDraft }) {
  const tr = locale === 'tr';
  const stamps = draft.kind === 'stamps';
  const none = tr ? 'Yok' : 'None';
  const withCurrent = (choices: readonly number[], now: number) => (choices.includes(now) ? choices : [...choices, now].sort((a, b) => a - b));
  const setTier = (index: number, patch: Partial<ProgramDraft['tiers'][number]>) =>
    set({ tiers: draft.tiers.map((t, i) => (i === index ? { ...t, ...patch } : t)) });

  return (
    <ul className="pn-list">
      <Fold label={tr ? 'Katılınca hediye' : 'Gift for joining'} value={welcomeLabel(draft.kind, draft.welcomeBonus, locale)}>
        <div className="flex items-center gap-2 text-[15px] text-pn-ink">
          <NumberInput
            value={draft.welcomeBonus}
            min={0}
            max={stamps ? L.welcomeBonusMaxStamps : L.welcomeBonusMaxPoints}
            onChange={(n) => set({ welcomeBonus: n })}
            label={tr ? 'Katılınca hediye' : 'Gift for joining'}
          />
          {stamps ? (tr ? 'damga' : 'stamps') : tr ? 'puan' : 'points'}
        </div>
        <Hint>{tr ? 'Kartını yeni açan müşteriye verilir. 0 yazarsanız hediye olmaz.' : 'Given to a customer who opens the card. 0 means no gift.'}</Hint>
      </Fold>

      <Fold label={tr ? 'İki ziyaret arası' : 'Between two visits'} value={cooldownLabel(draft.visitCooldownMinutes, locale)}>
        <PulseSelect
          value={String(draft.visitCooldownMinutes)}
          onChange={(v) => set({ visitCooldownMinutes: Number(v) })}
          ariaLabel={tr ? 'İki ziyaret arası bekleme' : 'Wait between two visits'}
          className="w-full max-w-[260px]"
          options={withCurrent(COOLDOWN_CHOICES, draft.visitCooldownMinutes).map((m) => ({ value: String(m), label: cooldownLabel(m, locale) }))}
        />
        <Hint>{tr ? 'Bir ziyaret iki kez sayılmaz. Gerekirse kasada yine de eklersiniz.' : 'One visit is not counted twice. At the counter you can still add it.'}</Hint>
      </Fold>

      <Fold label={tr ? 'Bakiyenin süresi' : 'The balance lasts'} value={expiryLabel(draft.expiryDays, locale)}>
        <PulseSelect
          value={String(draft.expiryDays ?? 0)}
          onChange={(v) => set({ expiryDays: Number(v) || null })}
          ariaLabel={tr ? 'Bakiyenin süresi' : 'How long the balance lasts'}
          className="w-full max-w-[260px]"
          options={withCurrent(EXPIRY_CHOICES, draft.expiryDays ?? 0).map((d) => ({ value: String(d), label: expiryLabel(d || null, locale) }))}
        />
        <Hint>{tr ? 'Bu kadar süre hiç gelmeyen üyenin bakiyesi sıfırlanır.' : 'The balance is cleared when a member has not come for this long.'}</Hint>
      </Fold>

      <Fold label={tr ? 'Doğum günü hediyesi' : 'Birthday gift'} value={draft.birthdayReward.trim() || none}>
        <input
          value={draft.birthdayReward}
          maxLength={L.birthdayRewardMax}
          onChange={(e) => set({ birthdayReward: e.target.value })}
          className="bz-input w-full max-w-[420px]"
          placeholder={tr ? 'Doğum gününüzde bir kahve bizden' : 'A free coffee on your birthday'}
          aria-label={tr ? 'Doğum günü hediyesi' : 'Birthday gift'}
        />
        <Hint>{tr ? 'Yılda bir kez, üyenin doğduğu ay içinde verilir. Boşsa hediye olmaz.' : 'Once a year, in the member’s birth month. Empty means no gift.'}</Hint>
      </Fold>

      <Fold label={tr ? 'Seviyeler' : 'Tiers'} value={tiersLabel(draft.tiers, locale)}>
        {draft.tiers.length > 0 && (
          <ul className="pn-list -mt-2">
            {draft.tiers.map((t, i) => (
              <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto_44px] items-center gap-2 py-3">
                <input value={t.name} maxLength={L.tierNameMax} onChange={(e) => setTier(i, { name: e.target.value })} className="bz-input min-w-0" placeholder={tr ? 'Gümüş' : 'Silver'} aria-label={tr ? 'Seviyenin adı' : 'Name of the tier'} />
                <span className="flex items-center gap-2 text-[14px] text-pn-ink">
                  <NumberInput value={t.minVisits} min={1} max={L.tierMinVisitsMax} onChange={(n) => setTier(i, { minVisits: n })} label={tr ? 'Kaç ziyaretten sonra' : 'After how many visits'} className="w-16" />
                  {tr ? 'ziyaret' : 'visits'}
                </span>
                <button type="button" onClick={() => set({ tiers: draft.tiers.filter((_, j) => j !== i) })} className="pn-quiet-btn" aria-label={tr ? `${t.name || 'Seviye'} seviyesini sil` : `Delete ${t.name || 'tier'}`}>
                  <Trash2 size={17} aria-hidden="true" />
                </button>
                <input value={t.perk} maxLength={L.tierPerkMax} onChange={(e) => setTier(i, { perk: e.target.value })} className="bz-input col-span-3 min-w-0" placeholder={tr ? 'Her ziyarette ücretsiz içecek' : 'A free drink on every visit'} aria-label={tr ? 'Ayrıcalığı' : 'What they get'} />
              </li>
            ))}
          </ul>
        )}
        {draft.tiers.length < L.tiersMax && (
          <button type="button" className="bz-btn mt-1" onClick={() => set({ tiers: [...draft.tiers, { name: '', minVisits: (draft.tiers.at(-1)?.minVisits ?? 5) + 5, perk: '' }] })}>
            <Plus size={16} aria-hidden="true" />
            {tr ? 'Seviye ekle' : 'Add a tier'}
          </button>
        )}
        <Hint>{tr ? 'Çok gelen üyeye ayrıcalık. Kasada siz uygularsınız, en çok 3 seviye olur.' : 'A benefit for members who come often. You apply it at the counter; 3 tiers at most.'}</Hint>
      </Fold>

      <Fold label={tr ? 'Koşullar' : 'Terms'} value={draft.terms.trim() || none}>
        <textarea
          value={draft.terms}
          maxLength={L.termsMax}
          onChange={(e) => set({ terms: e.target.value })}
          rows={3}
          className="bz-input w-full"
          placeholder={tr ? 'Ödüller nakde çevrilmez.' : 'Rewards cannot be exchanged for cash.'}
          aria-label={tr ? 'Koşullar' : 'Terms'}
        />
        <Hint>{tr ? 'Müşteri kartında okur.' : 'The customer reads them on the card.'}</Hint>
      </Fold>
    </ul>
  );
}

/** Publishing accepts the business addendum (§61): it stands next to every publish button. */
export function PublishTerms({ locale, className = '' }: { locale: Locale; className?: string }) {
  const tr = locale === 'tr';
  const link = (
    <a href={`/${locale}/sadakat-isletme-eki`} target="_blank" rel="noopener" className="text-pn-ink underline underline-offset-4">
      {tr ? 'sadakat programı işletme ekini' : 'loyalty programme business addendum'}
    </a>
  );
  return (
    <p className={`text-[13px] leading-[1.55] text-pn-muted ${className}`}>
      {tr ? (
        <>Yayınlayınca {link} kabul edersiniz: üye bilgilerinden işletmeniz sorumludur, yorum karşılığında ödül verilmez.</>
      ) : (
        <>By publishing you accept the {link}: your business is responsible for member data, and nothing is given in return for a review.</>
      )}
    </p>
  );
}
