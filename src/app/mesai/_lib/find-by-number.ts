/**
 * Looking somebody up by their staff number (CLAUDE.md §68). A number has
 * four digits: whoever may try many of them finds one, and with it a name
 * and whether that person is at work. So there is a limit on wrong ones, and
 * within a business the numbers are looked up one after the other. Sent all
 * at once they would otherwise be answered before the first wrong one is
 * counted.
 */
import { blockKey, isBlocked, rateLimit } from '@/lib/rate-limit';
import { isStaffCode } from '@/lib/attendance';
import { findStaffByCode, type StaffView } from '@/lib/attendance-server';

export interface WrongNumberLimit {
  /** Whose wrong numbers are counted together. */
  key: string;
  max: number;
  windowMs: number;
  /** How long nobody is looked up any more once there were more. */
  blockMs: number;
}

/** What waits for its turn, by business. This server is one process (CLAUDE.md §55); with several, each would let one through at a time. */
const queues = new Map<string, Promise<unknown>>();

async function inTurn<T>(key: string, run: () => Promise<T>): Promise<T> {
  const mine = (queues.get(key) ?? Promise.resolve()).then(run);
  const done = mine.catch(() => undefined);
  queues.set(key, done);
  try {
    return await mine;
  } finally {
    if (queues.get(key) === done) queues.delete(key);
  }
}

/** Beside the counter, not in its place: when the block is over, the count still stands. */
const blockOf = (key: string) => `${key}:blocked`;

export function findByNumber(
  restaurantId: string,
  code: string,
  limits: readonly WrongNumberLimit[],
): Promise<StaffView | 'WRONG_CODE' | 'TOO_MANY_TRIES'> {
  return inTurn(restaurantId, async () => {
    if (limits.some(({ key }) => isBlocked(blockOf(key)))) return 'TOO_MANY_TRIES';
    const staff = isStaffCode(code) ? await findStaffByCode(restaurantId, code) : null;
    if (staff) return staff;
    for (const { key, max, windowMs, blockMs } of limits) {
      if (!(await rateLimit(key, max, windowMs)).allowed) blockKey(blockOf(key), blockMs);
    }
    return 'WRONG_CODE';
  });
}
