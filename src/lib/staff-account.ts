/**
 * Accounts of the staff panel (CLAUDE.md §69). Server only.
 *
 * Nobody signs up here. The business puts a person on its staff list and
 * hands them a way in: a link (mail, WhatsApp, a QR code on the owner's
 * screen) or a password.
 *
 * - One row per business. Somebody who works at two cafés has two, each café
 *   decides about its own and learns nothing about the other. One phone can be
 *   signed in to both.
 * - Opening a link changes nothing (mail and chat programs open links by
 *   themselves); using it does, and ends every other link of that person.
 * - A session is a row of `staff_devices` with `signedInAt`. The phone keeps
 *   the token in a cookie only /personel receives, the table keeps its hash.
 *   The same token tells the door whose phone it is.
 * - Never a panel session: other cookie, other tables, nothing of `User`.
 */
import { randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { BCRYPT_COST } from '@/lib/bcrypt-config';
import { SITE_URL } from '@/lib/site';
import { newPhoneToken, phoneTokenHash, readPhoneToken } from '@/lib/attendance-door';
import { AttendanceError } from '@/lib/attendance-server';
import {
  givenPasswordForm,
  passwordIssue,
  phoneLabel,
  staffAccessOf,
  suggestStaffPassword,
  type PasswordIssue,
  type StaffAccess,
  type StaffIdentity,
} from '@/lib/staff-access';
import { STAFF_LINK_MS, checkStaffLink, issueStaffLink, readStaffLink, type StaffLinkKind } from '@/lib/staff-link';

/** Workplaces one phone can be signed in to. */
export const MAX_WORKPLACES = 5;
/** Phones one person can be signed in on; the one not used for longest makes room. */
const MAX_PHONES = 8;
/** A phone nobody has opened the panel with for this long has to sign in again. */
export const SESSION_IDLE_MS = 180 * 86_400_000;

export class StaffAccountError extends Error {
  constructor(
    readonly code: 'WEAK_PASSWORD' | 'WRONG_PASSWORD' | 'NO_EMAIL' | 'LINK_USED' | 'LINK_EXPIRED' | 'LINK_BAD' | 'LEFT',
    readonly status: number,
    readonly data: Record<string, unknown> = {},
  ) {
    super(code);
    this.name = 'StaffAccountError';
  }
}

// ─── passwords ────────────────────────────────────────────────────────────

/** A password to hand out, from the system's own randomness. */
export const newStaffPassword = (): string => suggestStaffPassword((below) => randomInt(0, below));

function refuseWeak(issue: PasswordIssue | null): void {
  if (issue) throw new StaffAccountError('WEAK_PASSWORD', 400, { issue });
}

let dummyHash: Promise<string> | null = null;
/** The same work for somebody who does not exist, so the time says nothing. */
async function burnPassword(password: string): Promise<void> {
  dummyHash ??= bcrypt.hash('buaze-staff-timing', BCRYPT_COST);
  await bcrypt.compare(password, await dummyHash);
}

async function matches(password: string, row: { passwordHash: string | null; passwordGiven: boolean }): Promise<boolean> {
  if (!row.passwordHash) return false;
  // One that was handed out is compared without its dashes and capitals.
  return bcrypt.compare(row.passwordGiven ? givenPasswordForm(password) : password, row.passwordHash).catch(() => false);
}

// ─── signed-in phones ─────────────────────────────────────────────────────

/** `a.b.c` in the cookie → the tokens, newest workplace first. */
export function readStaffTokens(value: string | null | undefined): string[] {
  const tokens = (value ?? '').split('.').flatMap((part) => readPhoneToken(part) ?? []);
  return [...new Set(tokens)].slice(0, MAX_WORKPLACES);
}

export const writeStaffTokens = (tokens: readonly string[]): string => tokens.slice(0, MAX_WORKPLACES).join('.');

/** What a phone gets when somebody signs in on it. */
export interface OpenedPhone {
  restaurantId: string;
  slug: string;
  staffId: string;
  token: string;
  /** The token of this phone that ended with it. */
  replaces: string | null;
}

/**
 * Signs a person in on a phone. The phone's row for this business goes on
 * (whoever used it before), with a new token.
 */
async function openPhone(
  tx: Prisma.TransactionClient,
  person: { id: string; restaurantId: string; slug: string },
  phone: { tokens: readonly string[]; userAgent: string | null },
  now: Date,
): Promise<OpenedPhone> {
  const token = newPhoneToken();
  const byHash = new Map(phone.tokens.map((own) => [phoneTokenHash(own), own]));
  const row = await tx.staffDevice.findFirst({
    where: { restaurantId: person.restaurantId, tokenHash: { in: [...byHash.keys()] } },
    select: { id: true, tokenHash: true },
  });
  const data = { staffId: person.id, tokenHash: phoneTokenHash(token), signedInAt: now, lastSeenAt: now, label: phoneLabel(phone.userAgent) };
  if (row) await tx.staffDevice.update({ where: { id: row.id }, data, select: { id: true } });
  else await tx.staffDevice.create({ data: { restaurantId: person.restaurantId, ...data }, select: { id: true } });
  const extra = await tx.staffDevice.findMany({
    where: { staffId: person.id, signedInAt: { not: null } },
    orderBy: { lastSeenAt: 'desc' },
    skip: MAX_PHONES,
    select: { id: true },
  });
  if (extra.length > 0) await tx.staffDevice.updateMany({ where: { id: { in: extra.map((old) => old.id) } }, data: { signedInAt: null } });
  return { restaurantId: person.restaurantId, slug: person.slug, staffId: person.id, token, replaces: row ? (byHash.get(row.tokenHash) ?? null) : null };
}

/** The phone's tokens after signing in: the new ones first. */
export function tokensAfter(tokens: readonly string[], opened: readonly OpenedPhone[]): string[] {
  const gone = new Set(opened.flatMap((phone) => phone.replaces ?? []));
  return [...opened.map((phone) => phone.token), ...tokens.filter((token) => !gone.has(token))].slice(0, MAX_WORKPLACES);
}

export interface StaffSession {
  token: string;
  deviceId: string;
  lastSeenAt: Date;
  staffId: string;
  name: string;
  title: string | null;
  email: string | null;
  phone: string | null;
  code: string;
  hasPassword: boolean;
  /** The business chose the password. */
  passwordGiven: boolean;
  restaurant: { id: string; slug: string; name: string; isActive: boolean; attendanceEnabled: boolean; userId: string | null };
}

const SESSION_SELECT = {
  id: true,
  tokenHash: true,
  lastSeenAt: true,
  staff: {
    select: {
      id: true,
      name: true,
      title: true,
      email: true,
      phone: true,
      code: true,
      passwordHash: true,
      passwordGiven: true,
      archivedAt: true,
    },
  },
  restaurant: { select: { id: true, slug: true, name: true, isActive: true, attendanceEnabled: true, userId: true } },
} satisfies Prisma.StaffDeviceSelect;

/** Who is signed in on this phone, in the order of the cookie. Somebody who has left is not. */
export async function loadStaffSessions(tokens: readonly string[], now: Date = new Date()): Promise<StaffSession[]> {
  if (tokens.length === 0) return [];
  const rows = await prisma.staffDevice.findMany({
    where: {
      tokenHash: { in: tokens.map(phoneTokenHash) },
      signedInAt: { not: null },
      lastSeenAt: { gt: new Date(now.getTime() - SESSION_IDLE_MS) },
      staff: { archivedAt: null },
    },
    select: SESSION_SELECT,
  });
  const byHash = new Map(rows.map((row) => [row.tokenHash, row]));
  return tokens.flatMap((token): StaffSession[] => {
    const row = byHash.get(phoneTokenHash(token));
    if (!row) return [];
    const { passwordHash, archivedAt: _archivedAt, id, ...staff } = row.staff;
    return [{ token, deviceId: row.id, lastSeenAt: row.lastSeenAt, staffId: id, ...staff, hasPassword: passwordHash !== null, restaurant: row.restaurant }];
  });
}

/** Written at most twice a day per phone. */
export async function touchStaffSession(session: Pick<StaffSession, 'deviceId' | 'lastSeenAt'>, now: Date = new Date()): Promise<void> {
  if (now.getTime() - session.lastSeenAt.getTime() < 12 * 3_600_000) return;
  await prisma.staffDevice.updateMany({ where: { id: session.deviceId }, data: { lastSeenAt: now } });
}

/** "Bu telefondan çık": the row goes, so the door asks for the number again too. */
export async function closeStaffSessions(tokens: readonly string[]): Promise<void> {
  if (tokens.length === 0) return;
  await prisma.staffDevice.deleteMany({ where: { tokenHash: { in: tokens.map(phoneTokenHash) } } });
}

// ─── signing in ───────────────────────────────────────────────────────────

/** People who can be behind one e-mail address or phone number: one per workplace. */
const CANDIDATES = 5;

/**
 * Signs in with a password; null when nobody fits. The same address and
 * password at two workplaces open both. `slug` is the workplace a staff
 * number belongs to: four digits alone name nobody.
 */
export async function signInStaff(input: {
  identity: StaffIdentity;
  password: string;
  slug: string | null;
  tokens: readonly string[];
  userAgent: string | null;
  now?: Date;
}): Promise<OpenedPhone[] | null> {
  const { identity, password, slug } = input;
  const now = input.now ?? new Date();
  const rows =
    identity.kind === 'code' && !slug
      ? []
      : await prisma.staffMember.findMany({
          where: {
            archivedAt: null,
            passwordHash: { not: null },
            ...(identity.kind === 'code' ? { code: identity.value, restaurant: { slug: slug! } } : { [identity.kind]: identity.value }),
          },
          select: { id: true, restaurantId: true, passwordHash: true, passwordGiven: true, restaurant: { select: { slug: true } } },
          orderBy: { createdAt: 'desc' },
          take: CANDIDATES,
        });
  if (rows.length === 0) await burnPassword(password);
  const people: { id: string; restaurantId: string; slug: string }[] = [];
  for (const row of rows) if (await matches(password, row)) people.push({ id: row.id, restaurantId: row.restaurantId, slug: row.restaurant.slug });
  if (people.length === 0) return null;
  // The workplace whose address was opened comes first.
  people.sort((a, b) => Number(b.slug === slug) - Number(a.slug === slug));
  return prisma.$transaction(async (tx) => {
    const opened: OpenedPhone[] = [];
    for (const person of people) {
      opened.push(await openPhone(tx, person, input, now));
      await tx.staffMember.updateMany({ where: { id: person.id, joinedAt: null }, data: { joinedAt: now, invitedAt: null, invitedVia: null } });
    }
    return opened;
  });
}

// ─── links ────────────────────────────────────────────────────────────────

export const staffPanelUrl = (path = ''): string => `${SITE_URL}/personel${path}`;

export interface LinkPerson {
  id: string;
  kind: StaffLinkKind;
  name: string;
  code: string;
  hasPassword: boolean;
  /** Something to sign in with next to the password. */
  identity: 'email' | 'phone' | 'code';
  restaurant: { id: string; slug: string; name: string };
}

export type LinkAnswer =
  | { state: 'ok'; person: LinkPerson }
  /** Ours, but no longer good; `person` is who it was for. */
  | { state: 'used' | 'expired'; kind: StaffLinkKind; staffId: string; slug: string }
  | { state: 'bad' };

const LINK_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  code: true,
  linkVersion: true,
  passwordHash: true,
  archivedAt: true,
  restaurant: { select: { id: true, slug: true, name: true } },
} satisfies Prisma.StaffMemberSelect;

/** What a link is worth now. Reading it changes nothing. */
export async function openStaffLink(token: unknown, now: Date = new Date()): Promise<LinkAnswer> {
  const link = readStaffLink(token);
  const row = link && (await prisma.staffMember.findUnique({ where: { id: link.staffId }, select: LINK_SELECT }));
  if (!link || !row) return { state: 'bad' };
  const state = checkStaffLink(link, row.linkVersion, now);
  if (state === 'bad') return { state };
  // Somebody who has left has no way in, whatever they still hold.
  if (state !== 'ok' || row.archivedAt) return { state: state === 'expired' ? 'expired' : 'used', kind: link.kind, staffId: row.id, slug: row.restaurant.slug };
  return {
    state,
    person: {
      id: row.id,
      kind: link.kind,
      name: row.name,
      code: row.code,
      hasPassword: row.passwordHash !== null,
      identity: row.email ? 'email' : row.phone ? 'phone' : 'code',
      restaurant: row.restaurant,
    },
  };
}

/**
 * Uses a link: the password is set (an invitation also works without one)
 * and the phone is signed in. Two taps at once: the second finds it used.
 */
export async function acceptStaffLink(input: {
  token: string;
  password: string | null;
  tokens: readonly string[];
  userAgent: string | null;
  now?: Date;
}): Promise<OpenedPhone> {
  const now = input.now ?? new Date();
  const link = readStaffLink(input.token);
  if (!link) throw new StaffAccountError('LINK_BAD', 400);
  if (input.password === null && link.kind === 'reset') throw new StaffAccountError('WEAK_PASSWORD', 400, { issue: 'short' });
  const known = await prisma.staffMember.findUnique({ where: { id: link.staffId }, select: LINK_SELECT });
  if (!known) throw new StaffAccountError('LINK_BAD', 400);
  if (input.password !== null) refuseWeak(passwordIssue(input.password, known));
  // Before the transaction: it takes a third of a second.
  const passwordHash = input.password === null ? null : await bcrypt.hash(input.password, BCRYPT_COST);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "staff_members" WHERE "id" = ${link.staffId} FOR UPDATE`;
    const row = await tx.staffMember.findUnique({ where: { id: link.staffId }, select: LINK_SELECT });
    const state = row ? checkStaffLink(link, row.linkVersion, now) : 'bad';
    if (!row || state === 'bad') throw new StaffAccountError('LINK_BAD', 400);
    if (row.archivedAt) throw new StaffAccountError('LEFT', 403);
    if (state !== 'ok') throw new StaffAccountError(state === 'expired' ? 'LINK_EXPIRED' : 'LINK_USED', 409);
    // A new password ends what was open with the old one.
    if (link.kind === 'reset') await tx.staffDevice.updateMany({ where: { staffId: row.id }, data: { signedInAt: null } });
    const opened = await openPhone(tx, { id: row.id, restaurantId: row.restaurant.id, slug: row.restaurant.slug }, input, now);
    await tx.staffMember.update({
      where: { id: row.id },
      data: {
        linkVersion: { increment: 1 },
        invitedAt: null,
        invitedVia: null,
        ...(passwordHash ? { passwordHash, passwordAt: now, passwordGiven: false } : {}),
      },
      select: { id: true },
    });
    await tx.staffMember.updateMany({ where: { id: row.id, joinedAt: null }, data: { joinedAt: now } });
    return opened;
  });
}

/** Everybody who gets a mail when a new password is asked for with this address. */
export async function peopleForReset(email: string, now: Date = new Date()): Promise<{ name: string; business: string; url: string }[]> {
  const rows = await prisma.staffMember.findMany({
    where: { email, archivedAt: null },
    select: { id: true, name: true, linkVersion: true, restaurant: { select: { name: true } } },
    orderBy: { createdAt: 'desc' },
    take: CANDIDATES,
  });
  return rows.map((row) => ({
    name: row.name,
    business: row.restaurant.name,
    url: staffPanelUrl(`/katil?t=${issueStaffLink('reset', row, STAFF_LINK_MS.reset, now).token}`),
  }));
}

// ─── the person's own changes ─────────────────────────────────────────────

/** Sets their own password; the other phones are signed out. One that exists has to be typed first. */
export async function changeStaffPassword(session: Pick<StaffSession, 'staffId' | 'deviceId'>, current: string | null, next: string, now: Date = new Date()): Promise<void> {
  const row = await prisma.staffMember.findUniqueOrThrow({
    where: { id: session.staffId },
    select: { name: true, email: true, phone: true, passwordHash: true, passwordGiven: true },
  });
  if (row.passwordHash && !(await matches(current ?? '', row))) throw new StaffAccountError('WRONG_PASSWORD', 403);
  refuseWeak(passwordIssue(next, row));
  const passwordHash = await bcrypt.hash(next, BCRYPT_COST);
  await prisma.$transaction([
    prisma.staffMember.update({
      where: { id: session.staffId },
      data: { passwordHash, passwordAt: now, passwordGiven: false, linkVersion: { increment: 1 } },
      select: { id: true },
    }),
    prisma.staffDevice.updateMany({ where: { staffId: session.staffId, NOT: { id: session.deviceId } }, data: { signedInAt: null } }),
  ]);
}

/** The address a new password is sent to: with a password in place it is asked for, or a borrowed phone could take the account. */
export async function changeStaffEmail(session: Pick<StaffSession, 'staffId' | 'restaurant'>, email: string | null, password: string | null): Promise<void> {
  const row = await prisma.staffMember.findUniqueOrThrow({
    where: { id: session.staffId },
    select: { email: true, passwordHash: true, passwordGiven: true },
  });
  if (row.email === email) return;
  if (row.passwordHash && !(await matches(password ?? '', row))) throw new StaffAccountError('WRONG_PASSWORD', 403);
  await prisma.$transaction(async (tx) => {
    // The lock of the whole business: an address belongs to one person of it.
    await tx.$queryRaw`SELECT "id" FROM "attendance_settings" WHERE "restaurant_id" = ${session.restaurant.id} FOR UPDATE`;
    const taken =
      email !== null &&
      (await tx.staffMember.findFirst({ where: { restaurantId: session.restaurant.id, email, archivedAt: null, id: { not: session.staffId } }, select: { id: true } }));
    // Without the colleague's name: this is a member of staff asking.
    if (taken) throw new AttendanceError('EMAIL_TAKEN');
    await tx.staffMember.update({ where: { id: session.staffId }, data: { email, linkVersion: { increment: 1 } }, select: { id: true } });
  });
}

// ─── what the business does ───────────────────────────────────────────────

const ACCESS_SELECT = {
  id: true,
  passwordHash: true,
  passwordAt: true,
  invitedAt: true,
  invitedVia: true,
  joinedAt: true,
  _count: { select: { devices: { where: { signedInAt: { not: null } } } } },
} satisfies Prisma.StaffMemberSelect;

/** Where everybody (or these people) stand, by staff id. */
export async function loadStaffAccess(restaurantId: string, now: Date = new Date(), staffIds?: readonly string[]): Promise<Map<string, StaffAccess>> {
  const rows = await prisma.staffMember.findMany({
    where: { restaurantId, ...(staffIds ? { id: { in: [...staffIds] } } : {}) },
    select: ACCESS_SELECT,
  });
  return new Map(rows.map(({ id, _count, ...row }) => [id, staffAccessOf({ ...row, phones: _count.devices }, now)]));
}

async function findPerson(restaurantId: string, staffId: string) {
  const row = await prisma.staffMember.findFirst({ where: { id: staffId, restaurantId, archivedAt: null }, select: LINK_SELECT });
  if (!row) throw new AttendanceError('NOT_FOUND');
  return row;
}

export interface StaffInvitation {
  url: string;
  expiresAt: Date;
  person: { id: string; name: string; email: string | null; phone: string | null; code: string };
  business: { id: string; slug: string; name: string };
}

/**
 * A way in for one person. `mail` needs their address; `qr` is scanned from
 * the owner's screen and ends after a quarter of an hour. Links that are out
 * already stay good until one of them is used.
 */
export async function inviteStaff(restaurantId: string, staffId: string, via: 'mail' | 'link' | 'qr', now: Date = new Date()): Promise<StaffInvitation> {
  const row = await findPerson(restaurantId, staffId);
  if (via === 'mail' && !row.email) throw new StaffAccountError('NO_EMAIL', 400);
  const { token, expiresAt } = issueStaffLink('join', row, via === 'qr' ? STAFF_LINK_MS.screen : STAFF_LINK_MS.join, now);
  const { id, name, email, phone, code, restaurant } = row;
  return { url: staffPanelUrl(`/katil?t=${token}`), expiresAt, person: { id, name, email, phone, code }, business: restaurant };
}

/** The invitation is on its way: the mail was taken, or the owner sent the link themselves. A link that was only made says nothing. */
export async function markInvited(restaurantId: string, staffId: string, via: 'mail' | 'link', now: Date = new Date()): Promise<void> {
  const { count } = await prisma.staffMember.updateMany({ where: { id: staffId, restaurantId, archivedAt: null }, data: { invitedAt: now, invitedVia: via } });
  if (count === 0) throw new AttendanceError('NOT_FOUND');
}

/** The business chooses the password. Phones that are open end, and so do invitations. */
export async function giveStaffPassword(restaurantId: string, staffId: string, password: string, now: Date = new Date()): Promise<void> {
  const row = await findPerson(restaurantId, staffId);
  refuseWeak(passwordIssue(password, row) ?? passwordIssue(givenPasswordForm(password), row));
  const passwordHash = await bcrypt.hash(givenPasswordForm(password), BCRYPT_COST);
  await prisma.$transaction([
    prisma.staffMember.update({
      where: { id: row.id },
      data: { passwordHash, passwordAt: now, passwordGiven: true, linkVersion: { increment: 1 }, invitedAt: null, invitedVia: null, joinedAt: null },
      select: { id: true },
    }),
    prisma.staffDevice.updateMany({ where: { staffId: row.id }, data: { signedInAt: null } }),
  ]);
}

/** Back to the number for the door alone. The phones stay known there. */
export async function closeStaffAccess(restaurantId: string, staffId: string): Promise<void> {
  const row = await findPerson(restaurantId, staffId);
  await prisma.$transaction([
    prisma.staffMember.update({
      where: { id: row.id },
      data: { passwordHash: null, passwordAt: null, passwordGiven: false, linkVersion: { increment: 1 }, invitedAt: null, invitedVia: null, joinedAt: null },
      select: { id: true },
    }),
    prisma.staffDevice.updateMany({ where: { staffId: row.id }, data: { signedInAt: null } }),
  ]);
}

export interface SignedInPhone {
  id: string;
  label: string | null;
  signedInAt: Date;
  lastSeenAt: Date;
}

export async function listStaffPhones(staffId: string): Promise<SignedInPhone[]> {
  const rows = await prisma.staffDevice.findMany({
    where: { staffId, signedInAt: { not: null } },
    orderBy: { lastSeenAt: 'desc' },
    select: { id: true, label: true, signedInAt: true, lastSeenAt: true },
  });
  return rows.map((row) => ({ ...row, signedInAt: row.signedInAt! }));
}

/** Signs one phone (or all of them) out. */
export async function signOutStaffPhone(staffId: string, deviceId: string | 'all'): Promise<void> {
  await prisma.staffDevice.updateMany({ where: { staffId, ...(deviceId === 'all' ? {} : { id: deviceId }) }, data: { signedInAt: null } });
}
