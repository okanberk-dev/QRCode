/**
 * Links that let a staff member into their panel (CLAUDE.md §69). Server
 * only, no database.
 *
 * A link is signed, not stored: `j` (invitation) or `r` (new password), when
 * it ends, whose it is, and a signature. The person's `linkVersion` is part
 * of the signature but not of the link: the row says which version counts, so
 * one more ends every link that is still open, wherever it was sent.
 */
import { createHmac, hkdfSync } from 'node:crypto';
import { sameSecret } from '@/lib/attendance-door';
import { INVITE_DAYS, SCREEN_LINK_MINUTES } from '@/lib/staff-access';

export type StaffLinkKind = 'join' | 'reset';

const MINUTE = 60_000;
/** The code on the owner's screen is scanned at once; a mail is read tomorrow. */
export const STAFF_LINK_MS = { join: INVITE_DAYS * 24 * 60 * MINUTE, screen: SCREEN_LINK_MINUTES * MINUTE, reset: 60 * MINUTE } as const;

export interface StaffLink {
  kind: StaffLinkKind;
  staffId: string;
  expiresAt: number;
  signature: string;
}

const LETTER: Record<StaffLinkKind, string> = { join: 'j', reset: 'r' };

function sign(kind: StaffLinkKind, staffId: string, expiresAt: number, linkVersion: number): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not set');
  const key = Buffer.from(hkdfSync('sha256', secret, 'buaze-staff', 'link-v1', 32));
  return createHmac('sha256', key).update(`${kind}:${staffId}:${expiresAt}:${linkVersion}`).digest('base64url').slice(0, 32);
}

export function issueStaffLink(
  kind: StaffLinkKind,
  person: { id: string; linkVersion: number },
  lastsMs: number,
  now: Date,
): { token: string; expiresAt: Date } {
  const expiresAt = now.getTime() + lastsMs;
  const token = `${LETTER[kind]}${expiresAt.toString(36)}.${person.id}.${sign(kind, person.id, expiresAt, person.linkVersion)}`;
  return { token, expiresAt: new Date(expiresAt) };
}

/** What a link says about itself. Worth nothing before `checkStaffLink`. */
export function readStaffLink(token: unknown): StaffLink | null {
  if (typeof token !== 'string') return null;
  const m = /^([jr])([0-9a-z]{6,12})\.([A-Za-z0-9_-]{8,40})\.([A-Za-z0-9_-]{32})$/.exec(token);
  return m ? { kind: m[1] === 'j' ? 'join' : 'reset', staffId: m[3], expiresAt: parseInt(m[2], 36), signature: m[4] } : null;
}

/** How many used or withdrawn links back a link is still recognised as one of ours. */
const REMEMBERED = 20;

/**
 * `ok`, `expired`, `used` (ours, but another one was used since or the access
 * was closed) or `bad` (not ours).
 */
export function checkStaffLink(link: StaffLink, linkVersion: number, now: Date): 'ok' | 'expired' | 'used' | 'bad' {
  const signedWith = (version: number) => sameSecret(sign(link.kind, link.staffId, link.expiresAt, version), link.signature);
  if (signedWith(linkVersion)) return now.getTime() < link.expiresAt ? 'ok' : 'expired';
  for (let version = linkVersion - 1; version >= Math.max(0, linkVersion - REMEMBERED); version -= 1) if (signedWith(version)) return 'used';
  return 'bad';
}
