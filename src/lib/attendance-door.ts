/**
 * Secrets of the door (CLAUDE.md §68). Server only, no database.
 *
 * - Door key: random, stored, inside the printed QR code. Renewing it makes
 *   every printed code useless.
 * - Screen code: what the tablet at the door shows. It changes every 30
 *   seconds and is worth something for one more window, so a photo of it is
 *   useless a minute later.
 * - Door pass: a scan is worth five minutes. The page exchanges the code for
 *   a signed pass, takes the secret out of the address bar and sends the pass
 *   with the tap; leaving the page open does not let anyone check out from
 *   home later.
 * - Phone token: typed the staff number once, remembered by an httpOnly
 *   cookie that only the business's own pages get; the database keeps its hash.
 *
 * Signing keys are derived from JWT_SECRET with their own labels, so none of
 * these can stand in for a panel or customer session.
 */
import { createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { SCREEN_CODE_SECONDS } from '@/lib/attendance';

export const SCREEN_CODE_WINDOW_MS = SCREEN_CODE_SECONDS * 1000;
export const DOOR_PASS_MS = 5 * 60_000;

function key(label: 'screen-v1' | 'pass-v1'): Buffer {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not set');
  return Buffer.from(hkdfSync('sha256', secret, 'buaze-attendance', label, 32));
}

function mac(label: 'screen-v1' | 'pass-v1', message: string, length: number): string {
  return createHmac('sha256', key(label)).update(message).digest('base64url').slice(0, length);
}

/** Constant-time comparison of two short secrets. */
export function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** A new door or screen key (22 characters). */
export function newDoorKey(): string {
  return randomBytes(16).toString('base64url');
}

export function isDoorKey(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{22}$/.test(value);
}

// ─── screen code ──────────────────────────────────────────────────────────

const SCREEN_CODE_LENGTH = 20;

function screenCodeAt(restaurantId: string, screenKey: string, window: number): string {
  return mac('screen-v1', `${restaurantId}:${screenKey}:${window}`, SCREEN_CODE_LENGTH);
}

/** The code the screen shows now and when it is replaced. */
export function currentScreenCode(restaurantId: string, screenKey: string, now: Date): { code: string; changesAt: number } {
  const window = Math.floor(now.getTime() / SCREEN_CODE_WINDOW_MS);
  return { code: screenCodeAt(restaurantId, screenKey, window), changesAt: (window + 1) * SCREEN_CODE_WINDOW_MS };
}

/** Is this the code on the screen, or the one just before it? */
export function isScreenCode(restaurantId: string, screenKey: string, code: unknown, now: Date): boolean {
  if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{20}$/.test(code)) return false;
  const window = Math.floor(now.getTime() / SCREEN_CODE_WINDOW_MS);
  return [window, window - 1].some((w) => sameSecret(screenCodeAt(restaurantId, screenKey, w), code));
}

// ─── door pass ────────────────────────────────────────────────────────────

export function issueDoorPass(restaurantId: string, now: Date): string {
  const expires = (now.getTime() + DOOR_PASS_MS).toString(36);
  return `${expires}.${mac('pass-v1', `${restaurantId}:${expires}`, 32)}`;
}

/** Milliseconds a pass is still good for; 0 when it is not (made up, over, another business). */
export function doorPassLeft(restaurantId: string, pass: unknown, now: Date): number {
  if (typeof pass !== 'string') return 0;
  const m = /^([0-9a-z]{6,12})\.([A-Za-z0-9_-]{32})$/.exec(pass);
  if (!m || !sameSecret(mac('pass-v1', `${restaurantId}:${m[1]}`, 32), m[2])) return 0;
  const left = parseInt(m[1], 36) - now.getTime();
  return left > 0 && left <= DOOR_PASS_MS ? left : 0;
}

export function isDoorPass(restaurantId: string, pass: unknown, now: Date): boolean {
  return doorPassLeft(restaurantId, pass, now) > 0;
}

// ─── remembered phone ─────────────────────────────────────────────────────

/** Longest a browser keeps a cookie. */
export const PHONE_COOKIE_MAX_AGE = 400 * 24 * 60 * 60;

export function phoneCookieName(slug: string): string {
  return `bzm_${slug}`;
}

/** Only this business's staff pages ever receive the cookie. */
export function phoneCookiePath(slug: string): string {
  return `/mesai/${slug}`;
}

export function newPhoneToken(): string {
  return randomBytes(24).toString('base64url');
}

export function readPhoneToken(value: string | null | undefined): string | null {
  return value && /^[A-Za-z0-9_-]{32}$/.test(value) ? value : null;
}

export function phoneTokenHash(token: string): string {
  return createHash('sha256').update(`buaze-attendance-phone:${token}`).digest('hex');
}
