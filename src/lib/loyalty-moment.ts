// What just happened to a card at the till, and what the customer is told
// about it (CLAUDE.md §61). Pure: tests/loyalty-moment.test.ts.
import { redeemableRewards, unitLabel, type LoyaltyKind, type LoyaltyRewardLike, type LoyaltyStampShape } from './loyalty';

export type CardMoment =
  | { kind: 'earn'; from: number; gained: number; rewardReady: boolean }
  | { kind: 'redeem'; left: number }
  | { kind: 'birthday'; gift: string | null };

export interface CardReading {
  balance: number;
  lastEvent: { id: string; type: string; rewardTitle: string | null } | null;
}

/** The newest thing worth showing since the card was last read. A correction downwards or a lapse changes the card quietly. */
export function cardMoment(before: CardReading, after: CardReading, rewards: LoyaltyRewardLike[]): CardMoment | null {
  const event = after.lastEvent;
  if (!event || event.id === before.lastEvent?.id) return null;
  const from = before.balance;
  const to = after.balance;
  if (event.type === 'redeem') return { kind: 'redeem', left: to };
  if (event.type === 'birthday') return { kind: 'birthday', gift: event.rewardTitle };
  if (to <= from) return null;
  return { kind: 'earn', from, gained: to - from, rewardReady: redeemableRewards(to, rewards).length > redeemableRewards(from, rewards).length };
}

export interface MomentWords {
  title: string;
  body?: string;
  confetti: boolean;
}

/** What people say when a reward is handed over: at a barber's it is not a meal. */
function enjoy(shape: LoyaltyStampShape, tr: boolean): string {
  if (!tr) return 'Enjoy!';
  if (shape === 'scissors') return 'Sıhhatler olsun!';
  if (shape === 'flower' || shape === 'paw') return 'Güle güle kullanın!';
  return 'Afiyet olsun!';
}

export function momentWords(moment: CardMoment, kind: LoyaltyKind, shape: LoyaltyStampShape, locale: 'tr' | 'en'): MomentWords {
  const tr = locale === 'tr';
  if (moment.kind === 'birthday') {
    return { title: tr ? 'İyi ki doğdunuz!' : 'Happy birthday!', body: moment.gift ?? undefined, confetti: true };
  }
  if (moment.kind === 'redeem') {
    const { left } = moment;
    const amount = `${left} ${unitLabel(kind, left, locale)}`;
    const body =
      kind === 'points'
        ? tr
          ? `${left} puanınız kaldı`
          : `You have ${amount} left`
        : left > 0
          ? tr
            ? `Yeni kartınız ${left} damgayla başladı`
            : `Your new card starts with ${amount}`
          : tr
            ? 'Yeni kartınız başladı'
            : 'Your new card has started';
    return { title: enjoy(shape, tr), body, confetti: true };
  }
  if (moment.rewardReady) {
    return { title: tr ? 'Ödülünüz hazır' : 'Your reward is ready', body: tr ? 'Kasada isteyin' : 'Ask for it at the counter', confetti: true };
  }
  const amount = `${moment.gained} ${unitLabel(kind, moment.gained, locale)}`;
  return { title: tr ? `${amount} eklendi` : `${amount} added`, confetti: false };
}
