'use client';

// What the till just did, on the customer's phone (CLAUDE.md §61): the same
// words, sound and timing on the card page and in the wallet.
import type { CardMoment, MomentWords } from '@/lib/loyalty-moment';
import { haptic, playSound } from '@/lib/loyalty-sound';
import ConfettiBurst from '../ConfettiBurst';

/** An open pass or sheet fades away before the card moves. */
export const UNCOVER_MS = 240;
/** The used card stands on its edge here (bzl-turn): the next one takes its place unseen. */
export const HALF_TURN_MS = 400;
/** The stamp lands first, then the words come. */
export const WORDS_AFTER_MS = 520;
/** Length of bzl-toast. */
export const WORDS_MS = 3400;

export type SaidWords = MomentWords & { key: number };

export function soundMoment(moment: CardMoment): void {
  haptic([18, 50, 24]);
  if (moment.kind !== 'earn') return playSound('reward');
  playSound('stamp');
  if (moment.rewardReady) window.setTimeout(() => playSound('reward'), 420);
}

/** The words over the card; the box is always there, so a screen reader hears what comes into it. */
export default function Moment({ words }: { words: SaidWords | null }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-[80] overflow-hidden" role="status">
      {words && (
        <div key={words.key}>
          <div
            className="bzl-toast mx-auto w-[min(calc(100%-32px),400px)] rounded-[24px] bg-[var(--cp-ink)] px-5 py-3.5 text-center text-[color:var(--cp-surface)]"
            style={{ marginTop: 'max(10px, env(safe-area-inset-top))' }}
          >
            <p className="text-[21px] font-semibold leading-[1.2] tracking-[-0.02em]">{words.title}</p>
            {words.body && <p className="mt-0.5 text-[15px] leading-[1.35]">{words.body}</p>}
          </div>
          {words.confetti && <ConfettiBurst className="left-1/2 top-[30%]" />}
        </div>
      )}
    </div>
  );
}
