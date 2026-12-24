/**
 * The owner's side of the card's rule (CLAUDE.md §60): one sentence they can
 * read out to a customer, the short values of the settings that stay folded,
 * and what is still missing. Pure and client-safe.
 */
import {
  activeRewards,
  normalizeKind,
  rewardInSentence,
  unitLabel,
  type LoyaltyKind,
  type LoyaltyProgramLike,
  type LoyaltyRewardLike,
  type LoyaltyTier,
} from '@/lib/loyalty';

type Locale = 'tr' | 'en';
type EarnRule = Pick<LoyaltyProgramLike, 'kind' | 'pointsPerVisit' | 'pointsPerSpend' | 'spendStep'>;

const number = (n: number, locale: Locale) => n.toLocaleString(locale === 'tr' ? 'tr-TR' : 'en-GB');

function list(parts: string[]): string {
  return parts.join(', ');
}

/** "Her ziyarete 1 damga. 6 damgaya ücretsiz filtre kahve, 10 damgaya bir dilim cheesecake." */
export function ruleSentence(program: EarnRule & { rewards: LoyaltyRewardLike[] }, locale: Locale): string {
  const tr = locale !== 'en';
  const kind = normalizeKind(program.kind);
  const earn: string[] = [];
  if (kind === 'stamps') earn.push(tr ? 'her ziyarete 1 damga' : '1 stamp for every visit');
  else {
    if (program.pointsPerVisit > 0) {
      const points = number(program.pointsPerVisit, locale);
      earn.push(tr ? `her ziyarete ${points} puan` : `${points} ${unitLabel('points', program.pointsPerVisit, 'en')} for every visit`);
    }
    if (program.pointsPerSpend > 0 && program.spendStep > 0) {
      const points = number(program.pointsPerSpend, locale);
      const step = number(program.spendStep, locale);
      earn.push(tr ? `her ${step} TL harcamaya ${points} puan` : `${points} ${unitLabel('points', program.pointsPerSpend, 'en')} for every ${step} TL spent`);
    }
  }
  const rewards = activeRewards(program.rewards)
    .filter((r) => r.title.trim())
    .map((r) => {
      const cost = number(r.cost, locale);
      return tr
        ? `${cost} ${kind === 'stamps' ? 'damgaya' : 'puana'} ${rewardInSentence(r.title.trim())}`
        : `${r.title.trim()} for ${cost} ${unitLabel(kind, r.cost, 'en')}`;
    });
  return [earn, rewards]
    .filter((parts) => parts.length > 0)
    .map((parts) => {
      const text = list(parts);
      return `${text.charAt(0).toLocaleUpperCase(tr ? 'tr' : 'en')}${text.slice(1)}.`;
    })
    .join(' ');
}

/** The same sentence for a heading: a number stays on the line of its unit. */
export function ruleHeadline(program: Parameters<typeof ruleSentence>[0], locale: Locale): string {
  return ruleSentence(program, locale).replace(/(\d) (?=\p{L})/gu, '$1\u00a0');
}

// ─── folded settings ──────────────────────────────────────────────────────

export const COOLDOWN_CHOICES = [0, 30, 60, 120, 240, 720, 1440] as const;
export const EXPIRY_CHOICES = [0, 90, 180, 365, 730] as const;

export function cooldownLabel(minutes: number, locale: Locale): string {
  const tr = locale !== 'en';
  if (minutes <= 0) return tr ? 'Bekleme yok' : 'No wait';
  if (minutes % 60 !== 0) return tr ? `${minutes} dakika` : `${minutes} minutes`;
  const hours = minutes / 60;
  return tr ? `${hours} saat` : `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
}

export function expiryLabel(days: number | null, locale: Locale): string {
  const tr = locale !== 'en';
  if (!days) return tr ? 'Süresiz' : 'Never';
  if (days % 365 === 0) {
    const years = days / 365;
    return tr ? `${years} yıl` : `${years} ${years === 1 ? 'year' : 'years'}`;
  }
  return tr ? `${days} gün` : `${days} days`;
}

export function welcomeLabel(kind: LoyaltyKind, bonus: number, locale: Locale): string {
  if (bonus <= 0) return locale === 'en' ? 'None' : 'Yok';
  return `${number(bonus, locale)} ${unitLabel(kind, bonus, locale)}`;
}

export function tiersLabel(tiers: Pick<LoyaltyTier, 'name'>[], locale: Locale): string {
  return list(tiers.map((t) => t.name.trim()).filter(Boolean)) || (locale === 'en' ? 'None' : 'Yok');
}

// ─── what is missing ──────────────────────────────────────────────────────

export interface ProgramProblems {
  name?: string;
  earn?: string;
  /** Reward index → what to write there. */
  rewards: Record<number, string>;
  /** No reward is open. */
  noReward?: string;
}

export function programProblems(
  draft: EarnRule & { name: string; rewards: LoyaltyRewardLike[] },
  locale: Locale,
): ProgramProblems {
  const tr = locale !== 'en';
  const problems: ProgramProblems = { rewards: {} };
  if (!draft.name.trim()) problems.name = tr ? 'Kartın adını yazın.' : 'Enter the name of the card.';
  if (normalizeKind(draft.kind) === 'points' && draft.pointsPerVisit <= 0 && (draft.pointsPerSpend <= 0 || draft.spendStep <= 0)) {
    problems.earn = tr ? 'Ziyarete ya da harcamaya puan yazın.' : 'Enter points for a visit or for spending.';
  }
  draft.rewards.forEach((r, i) => {
    if (!r.title.trim()) problems.rewards[i] = tr ? 'Ödülün adını yazın.' : 'Enter the name of the reward.';
  });
  if (!draft.rewards.some((r) => r.isActive !== false)) problems.noReward = tr ? 'En az bir ödül açık olmalı.' : 'At least one reward has to be on.';
  return problems;
}

export function ruleComplete(p: ProgramProblems): boolean {
  return !p.earn && !p.noReward && Object.keys(p.rewards).length === 0;
}
