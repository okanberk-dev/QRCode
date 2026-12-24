/**
 * Loyalty card — database operations (CLAUDE.md §60). Rules live in
 * `loyalty.ts`; this file turns them into atomic writes:
 *
 *  - every balance change is ONE conditional UPDATE (`updateMany` with the
 *    rule in `where`) plus a `LoyaltyEvent` row, in one transaction — two
 *    staff tapping "+1" at the same moment cannot both pass the visit
 *    cooldown, and a reward cannot take a balance below zero;
 *  - a lapsed balance (expiryDays) is written off lazily, before an earn and
 *    when a card is read.
 */
import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import QRCode from 'qrcode';
import { prisma } from '@/lib/prisma';
import type { PanelActor } from '@/lib/auth';
import { canAccessRestaurant, canWriteRestaurant, getTeamMemberRole } from '@/lib/panel-access';
import { joinName, readLoyaltyPortal, type LoyaltyPortal } from '@/lib/loyalty-portal';
import {
  LOYALTY_LIMITS,
  activeRewards,
  birthdayGiftAvailable,
  computeEarn,
  cooldownRemainingMs,
  expiredBalance,
  generateMemberCode,
  loyaltyCardPath,
  normalizeKind,
  readLoyaltyTiers,
  readStampShape,
  zonedMonthYear,
  type LookupQuery,
  type LoyaltyKind,
  type LoyaltyStampShape,
  type LoyaltyTier,
  maskPhoneForDisplay,
} from '@/lib/loyalty';

// ─── access ───────────────────────────────────────────────────────────────

/** Who made a balance change, and at which business's counter (home or branch, §61). */
export interface LoyaltyActor {
  id: string;
  source: string;
  restaurantId?: string | null;
}

export interface LoyaltyAccess {
  /** See the program, members and stats. */
  read: boolean;
  /** Counter work: add stamps / points, give rewards, enrol a customer. */
  operate: boolean;
  /** Program settings, publishing, deleting members, manual corrections. */
  manage: boolean;
}

/**
 * Viewers only read. Counter staff (team role `staff`) operate the counter
 * but do not change the program or delete customers; owners, team owners /
 * managers and admins do everything.
 */
export async function loyaltyAccess(actor: PanelActor, restaurantId: string): Promise<LoyaltyAccess> {
  const read = await canAccessRestaurant(actor, restaurantId);
  if (!read) return { read: false, operate: false, manage: false };
  const operate = await canWriteRestaurant(actor, restaurantId);
  if (!operate) return { read, operate: false, manage: false };
  if (actor.role !== 'team_member') return { read, operate, manage: true };
  const teamRole = await getTeamMemberRole(actor);
  return { read, operate, manage: teamRole === 'owner' || teamRole === 'manager' };
}

// ─── program ──────────────────────────────────────────────────────────────

export const LOYALTY_PROGRAM_SELECT = {
  id: true,
  restaurantId: true,
  slug: true,
  name: true,
  kind: true,
  pointsPerVisit: true,
  pointsPerSpend: true,
  spendStep: true,
  welcomeBonus: true,
  visitCooldownMinutes: true,
  expiryDays: true,
  birthdayReward: true,
  tiers: true,
  accentColor: true,
  terms: true,
  template: true,
  stampShape: true,
  portal: true,
  isActive: true,
  winbackEnabled: true,
  winbackDays: true,
  winbackMessage: true,
  winbackConfirmedAt: true,
  createdAt: true,
  updatedAt: true,
  rewards: {
    orderBy: [{ sortOrder: 'asc' }, { cost: 'asc' }],
    select: { id: true, title: true, description: true, cost: true, isActive: true, sortOrder: true },
  },
} satisfies Prisma.LoyaltyProgramSelect;

export type LoyaltyProgramRow = Prisma.LoyaltyProgramGetPayload<{ select: typeof LOYALTY_PROGRAM_SELECT }>;

export interface LoyaltyProgramDto {
  id: string;
  restaurantId: string;
  slug: string;
  name: string;
  kind: LoyaltyKind;
  pointsPerVisit: number;
  pointsPerSpend: number;
  spendStep: number;
  welcomeBonus: number;
  visitCooldownMinutes: number;
  expiryDays: number | null;
  birthdayReward: string | null;
  tiers: LoyaltyTier[];
  accentColor: string | null;
  terms: string | null;
  template: string | null;
  stampShape: LoyaltyStampShape;
  portal: LoyaltyPortal;
  isActive: boolean;
  winbackEnabled: boolean;
  winbackDays: number;
  winbackMessage: string | null;
  winbackConfirmedAt: string | null;
  createdAt: string;
  updatedAt: string;
  rewards: Array<{ id: string; title: string; description: string | null; cost: number; isActive: boolean; sortOrder: number }>;
}

export function toProgramDto(row: LoyaltyProgramRow): LoyaltyProgramDto {
  return {
    ...row,
    kind: normalizeKind(row.kind),
    tiers: readLoyaltyTiers(row.tiers),
    stampShape: readStampShape(row.stampShape),
    portal: readLoyaltyPortal(row.portal),
    winbackConfirmedAt: row.winbackConfirmedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * The program a business works with: its own, or — for a branch of a chain
 * (§61) — the home business's program. `program.restaurantId !== id` means
 * the business is a branch: it runs the counter but does not edit the card.
 */
export async function loadLoyaltyProgram(restaurantId: string): Promise<LoyaltyProgramRow | null> {
  const own = await prisma.loyaltyProgram.findUnique({ where: { restaurantId }, select: LOYALTY_PROGRAM_SELECT });
  if (own) return own;
  const link = await prisma.loyaltyProgramBranch.findUnique({
    where: { restaurantId },
    select: { program: { select: LOYALTY_PROGRAM_SELECT } },
  });
  return link?.program ?? null;
}

// ─── chain branches (§61) ─────────────────────────────────────────────────

export interface LoyaltyChainDto {
  homeRestaurantId: string;
  homeName: string;
  /** The business being viewed is a branch (counter only). */
  isBranch: boolean;
  branches: Array<{ restaurantId: string; name: string }>;
}

export async function loadLoyaltyChain(program: { id: string; restaurantId: string }, viewedRestaurantId: string): Promise<LoyaltyChainDto> {
  const [home, branches] = await prisma.$transaction([
    prisma.restaurant.findUnique({ where: { id: program.restaurantId }, select: { name: true } }),
    prisma.loyaltyProgramBranch.findMany({
      where: { programId: program.id },
      orderBy: { createdAt: 'asc' },
      select: { restaurantId: true, restaurant: { select: { name: true } } },
    }),
  ]);
  return {
    homeRestaurantId: program.restaurantId,
    homeName: home?.name ?? '',
    isBranch: program.restaurantId !== viewedRestaurantId,
    branches: branches.map((b) => ({ restaurantId: b.restaurantId, name: b.restaurant.name })),
  };
}

/** The same owner's other businesses that can join this card: no card of their own, not a branch elsewhere. */
export async function loyaltyBranchCandidates(program: { id: string; restaurantId: string }) {
  const home = await prisma.restaurant.findUnique({ where: { id: program.restaurantId }, select: { userId: true } });
  if (!home) return [];
  const rows = await prisma.restaurant.findMany({
    where: { userId: home.userId, id: { not: program.restaurantId }, loyaltyProgram: null, loyaltyBranchOf: null },
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true, isActive: true },
    take: 100,
  });
  return rows.map((r) => ({ restaurantId: r.id, name: r.name, isActive: r.isActive }));
}

/** Programs of the same owner's other businesses that this business could join as a branch. */
export async function loyaltyChainHomeOptions(restaurantId: string) {
  const r = await prisma.restaurant.findUnique({ where: { id: restaurantId }, select: { userId: true } });
  if (!r) return [];
  const rows = await prisma.loyaltyProgram.findMany({
    where: { restaurant: { userId: r.userId, id: { not: restaurantId } } },
    select: { restaurantId: true, name: true, restaurant: { select: { name: true } } },
    take: 50,
  });
  return rows.map((p) => ({ restaurantId: p.restaurantId, programName: p.name, businessName: p.restaurant.name }));
}

/**
 * Makes `branchId` a branch of the program. Same owner only; the branch
 * must have no card of its own and must not be a branch elsewhere (the
 * unique index on restaurant_id is the final guard).
 */
export async function linkLoyaltyBranch(program: { id: string; restaurantId: string }, branchId: string): Promise<void> {
  if (branchId === program.restaurantId) throw new LoyaltyError('INVALID_BRANCH', 400);
  const [home, branch] = await prisma.$transaction([
    prisma.restaurant.findUnique({ where: { id: program.restaurantId }, select: { userId: true } }),
    prisma.restaurant.findUnique({
      where: { id: branchId },
      select: { userId: true, loyaltyProgram: { select: { id: true } }, loyaltyBranchOf: { select: { programId: true } } },
    }),
  ]);
  if (!home || !branch || branch.userId !== home.userId) throw new LoyaltyError('INVALID_BRANCH', 400);
  if (branch.loyaltyProgram) throw new LoyaltyError('HAS_OWN_PROGRAM', 409);
  if (branch.loyaltyBranchOf) {
    if (branch.loyaltyBranchOf.programId === program.id) return;
    throw new LoyaltyError('BRANCH_ELSEWHERE', 409);
  }
  try {
    await prisma.loyaltyProgramBranch.create({ data: { programId: program.id, restaurantId: branchId } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw new LoyaltyError('BRANCH_ELSEWHERE', 409);
    throw err;
  }
}

export async function unlinkLoyaltyBranch(program: { id: string }, branchId: string): Promise<boolean> {
  const r = await prisma.loyaltyProgramBranch.deleteMany({ where: { programId: program.id, restaurantId: branchId } });
  return r.count > 0;
}

export interface ProgramInput {
  name: string;
  kind: LoyaltyKind;
  pointsPerVisit: number;
  pointsPerSpend: number;
  spendStep: number;
  welcomeBonus: number;
  visitCooldownMinutes: number;
  expiryDays: number | null;
  birthdayReward: string | null;
  tiers: LoyaltyTier[];
  accentColor: string | null;
  terms: string | null;
  template: string | null;
  /** Left out: the card keeps the shape it has. */
  stampShape?: LoyaltyStampShape;
  isActive: boolean;
  rewards: Array<{ id?: string; title: string; description?: string | null; cost: number; isActive?: boolean }>;
}

/** Problems a program would have once saved (Turkish + English messages). */
export function programInputProblems(input: ProgramInput): string[] {
  const problems: string[] = [];
  const active = input.rewards.filter((r) => r.isActive !== false);
  if (active.length === 0) problems.push('NO_ACTIVE_REWARD');
  if (input.kind === 'stamps' && input.rewards.some((r) => r.cost > LOYALTY_LIMITS.stampCostMax)) {
    problems.push('STAMP_COST_TOO_HIGH');
  }
  if (input.kind === 'points' && input.pointsPerVisit <= 0 && (input.pointsPerSpend <= 0 || input.spendStep <= 0)) {
    problems.push('NO_EARN_RULE');
  }
  if (input.kind === 'stamps' && input.welcomeBonus > LOYALTY_LIMITS.welcomeBonusMaxStamps) {
    problems.push('WELCOME_BONUS_TOO_HIGH');
  }
  return problems;
}

async function freeSlug(base: string, programId?: string): Promise<string> {
  const clean = base.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 60) || 'kart';
  const taken = await prisma.loyaltyProgram.findMany({
    where: { slug: { startsWith: clean }, ...(programId ? { NOT: { id: programId } } : {}) },
    select: { slug: true },
    take: 200,
  });
  const set = new Set(taken.map((t) => t.slug));
  if (!set.has(clean)) return clean;
  for (let i = 2; i < 500; i++) if (!set.has(`${clean}-${i}`)) return `${clean}-${i}`;
  return `${clean}-${randomBytes(3).toString('hex')}`;
}

/**
 * Creates or updates the business's program and replaces its reward list.
 * Rewards keep their id when sent back (history stays linked); rewards left
 * out are deleted. The public slug is the business slug at creation.
 */
export async function saveLoyaltyProgram(restaurantId: string, input: ProgramInput): Promise<LoyaltyProgramRow> {
  const existing = await prisma.loyaltyProgram.findUnique({
    where: { restaurantId },
    select: { id: true, rewards: { select: { id: true } } },
  });
  const restaurant = await prisma.restaurant.findUnique({ where: { id: restaurantId }, select: { slug: true } });
  const data = {
    name: input.name,
    kind: input.kind,
    pointsPerVisit: input.kind === 'points' ? input.pointsPerVisit : 0,
    pointsPerSpend: input.kind === 'points' ? input.pointsPerSpend : 0,
    spendStep: input.kind === 'points' ? input.spendStep : 0,
    welcomeBonus: input.welcomeBonus,
    visitCooldownMinutes: input.visitCooldownMinutes,
    expiryDays: input.expiryDays,
    birthdayReward: input.birthdayReward,
    tiers: input.tiers.length > 0 ? (input.tiers as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
    accentColor: input.accentColor,
    terms: input.terms,
    template: input.template,
    stampShape: input.stampShape === 'tick' ? null : input.stampShape,
    isActive: input.isActive,
  };

  const keepIds = new Set(
    input.rewards.map((r) => r.id).filter((id): id is string => Boolean(id && existing?.rewards.some((x) => x.id === id))),
  );

  return prisma.$transaction(async (tx) => {
    const program = existing
      ? await tx.loyaltyProgram.update({ where: { id: existing.id }, data, select: { id: true } })
      : await tx.loyaltyProgram.create({
          data: { ...data, restaurantId, slug: await freeSlug(restaurant?.slug ?? 'kart') },
          select: { id: true },
        });
    await tx.loyaltyReward.deleteMany({ where: { programId: program.id, id: { notIn: Array.from(keepIds) } } });
    for (let i = 0; i < input.rewards.length; i++) {
      const r = input.rewards[i];
      const values = {
        title: r.title,
        description: r.description ?? null,
        cost: r.cost,
        isActive: r.isActive !== false,
        sortOrder: i,
      };
      if (r.id && keepIds.has(r.id)) {
        await tx.loyaltyReward.update({ where: { id: r.id }, data: values });
      } else {
        await tx.loyaltyReward.create({ data: { ...values, programId: program.id } });
      }
    }
    return tx.loyaltyProgram.findUniqueOrThrow({ where: { id: program.id }, select: LOYALTY_PROGRAM_SELECT });
  });
}

// ─── members ──────────────────────────────────────────────────────────────

export const LOYALTY_MEMBER_SELECT = {
  id: true,
  code: true,
  name: true,
  firstName: true,
  lastName: true,
  customerAccountId: true,
  phone: true,
  email: true,
  birthMonth: true,
  birthDay: true,
  marketingConsent: true,
  balance: true,
  lifetimeEarned: true,
  visits: true,
  rewardsRedeemed: true,
  lastVisitAt: true,
  lastBirthdayRewardYear: true,
  joinedVia: true,
  createdAt: true,
} satisfies Prisma.LoyaltyMemberSelect;

export type LoyaltyMemberRow = Prisma.LoyaltyMemberGetPayload<{ select: typeof LOYALTY_MEMBER_SELECT }>;

/**
 * Member for the panel. Whole phone and e-mail only with `full` (owner,
 * workspace owner/manager, admin — `access.manage`); staff and viewers get
 * the masked phone and no e-mail, so personal data never reaches them in
 * the API either (§61).
 */
export function toMemberDto(row: LoyaltyMemberRow, opts: { full: boolean } = { full: false }) {
  const { customerAccountId, phone, email, ...rest } = row;
  return {
    ...rest,
    phone: opts.full ? phone : null,
    email: opts.full ? email : null,
    phoneMasked: maskPhoneForDisplay(phone),
    hasEmail: Boolean(email),
    hasAccount: Boolean(customerAccountId),
    lastVisitAt: row.lastVisitAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}
export type LoyaltyMemberDto = ReturnType<typeof toMemberDto>;

function newCardToken(): string {
  return randomBytes(24).toString('base64url');
}

function newCode(): string {
  let pool = randomBytes(32);
  let i = 0;
  return generateMemberCode(() => {
    if (i >= pool.length) {
      pool = randomBytes(32);
      i = 0;
    }
    return pool[i++];
  });
}

export class LoyaltyError extends Error {
  code: string;
  status: number;
  extra?: Record<string, unknown>;
  constructor(code: string, status = 400, extra?: Record<string, unknown>) {
    super(code);
    this.name = 'LoyaltyError';
    this.code = code;
    this.status = status;
    this.extra = extra;
  }
}

export interface NewMemberInput {
  firstName: string | null;
  lastName: string | null;
  /** Optional (2026-11-28): the customer may join without a phone. */
  phone: string | null;
  email: string | null;
  birthMonth: number | null;
  birthDay: number | null;
  marketingConsent: boolean;
  joinedVia: 'qr' | 'staff' | 'nfc' | 'account';
  /** Buaze customer account that owns the card (§61). */
  customerAccountId?: string | null;
}

/**
 * Creates a card. A phone already in the program → `PHONE_EXISTS` (409)
 * with the existing member id. The welcome bonus is booked as a `join` event.
 */
export async function createLoyaltyMember(
  program: { id: string; welcomeBonus: number },
  input: NewMemberInput,
  actor?: LoyaltyActor | null,
): Promise<LoyaltyMemberRow & { cardToken: string }> {
  if (input.phone) {
    const existing = await prisma.loyaltyMember.findUnique({
      where: { programId_phone: { programId: program.id, phone: input.phone } },
      select: { id: true },
    });
    if (existing) throw new LoyaltyError('PHONE_EXISTS', 409, { memberId: existing.id });
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        const member = await tx.loyaltyMember.create({
          data: {
            programId: program.id,
            cardToken: newCardToken(),
            code: newCode(),
            name: joinName(input.firstName, input.lastName),
            firstName: input.firstName,
            lastName: input.lastName,
            customerAccountId: input.customerAccountId ?? null,
            phone: input.phone,
            email: input.email,
            birthMonth: input.birthMonth,
            birthDay: input.birthDay,
            marketingConsent: input.marketingConsent,
            marketingConsentAt: input.marketingConsent ? new Date() : null,
            balance: program.welcomeBonus,
            lifetimeEarned: program.welcomeBonus,
            joinedVia: input.joinedVia,
          },
          select: { ...LOYALTY_MEMBER_SELECT, cardToken: true },
        });
        await tx.loyaltyEvent.create({
          data: {
            programId: program.id,
            memberId: member.id,
            type: 'join',
            amount: program.welcomeBonus,
            actorId: actor?.id ?? null,
            actorSource: actor?.source ?? null,
            restaurantId: actor?.restaurantId ?? null,
          },
        });
        return member;
      });
    } catch (err) {
      const e = err as { code?: string; meta?: { target?: unknown } };
      if (e.code !== 'P2002') throw err;
      const target = JSON.stringify(e.meta?.target ?? '');
      if (target.includes('customer_account') || target.includes('customerAccount')) {
        throw new LoyaltyError('ACCOUNT_HAS_CARD', 409);
      }
      if (target.includes('phone') && input.phone) {
        const again = await prisma.loyaltyMember.findUnique({
          where: { programId_phone: { programId: program.id, phone: input.phone } },
          select: { id: true },
        });
        throw new LoyaltyError('PHONE_EXISTS', 409, { memberId: again?.id ?? null });
      }
      // Code or token collision: try again with fresh random values.
    }
  }
  throw new LoyaltyError('CODE_EXHAUSTED', 500);
}

/** Members matching what the staff typed or scanned (max 8). */
export async function findLoyaltyMembers(programId: string, query: LookupQuery): Promise<LoyaltyMemberRow[]> {
  switch (query.kind) {
    case 'token': {
      const m = await prisma.loyaltyMember.findFirst({
        where: { programId, cardToken: query.token },
        select: LOYALTY_MEMBER_SELECT,
      });
      return m ? [m] : [];
    }
    case 'code': {
      const m = await prisma.loyaltyMember.findUnique({
        where: { programId_code: { programId, code: query.code } },
        select: LOYALTY_MEMBER_SELECT,
      });
      return m ? [m] : [];
    }
    case 'phone': {
      const m = await prisma.loyaltyMember.findUnique({
        where: { programId_phone: { programId, phone: query.phone } },
        select: LOYALTY_MEMBER_SELECT,
      });
      return m ? [m] : [];
    }
    case 'text': {
      const digits = query.text.replace(/\D/g, '');
      return prisma.loyaltyMember.findMany({
        where: {
          programId,
          OR: [
            { name: { contains: query.text, mode: 'insensitive' } },
            ...(digits.length >= 4 ? [{ phone: { endsWith: digits } }] : []),
          ],
        },
        orderBy: [{ lastVisitAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
        select: LOYALTY_MEMBER_SELECT,
        take: 8,
      });
    }
    default:
      return [];
  }
}

export type MemberSort = 'recent' | 'visits' | 'balance' | 'new';

export async function listLoyaltyMembers(
  programId: string,
  opts: { q?: string | null; sort?: MemberSort; cursor?: string | null; limit?: number; rewardReady?: boolean; minCost?: number },
) {
  const limit = Math.min(100, Math.max(1, opts.limit ?? 30));
  const q = (opts.q ?? '').trim().slice(0, 60);
  const digits = q.replace(/\D/g, '');
  const where: Prisma.LoyaltyMemberWhereInput = {
    programId,
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { code: { equals: q.toUpperCase().replace(/[\s-]/g, '') } },
            ...(digits.length >= 4 ? [{ phone: { contains: digits } }] : []),
          ],
        }
      : {}),
    ...(opts.rewardReady && typeof opts.minCost === 'number' ? { balance: { gte: opts.minCost } } : {}),
  };
  const orderBy: Prisma.LoyaltyMemberOrderByWithRelationInput[] =
    opts.sort === 'visits'
      ? [{ visits: 'desc' }, { id: 'desc' }]
      : opts.sort === 'balance'
        ? [{ balance: 'desc' }, { id: 'desc' }]
        : opts.sort === 'new'
          ? [{ createdAt: 'desc' }, { id: 'desc' }]
          : [{ lastVisitAt: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }];
  const [rows, total] = await prisma.$transaction([
    prisma.loyaltyMember.findMany({
      where,
      orderBy,
      select: LOYALTY_MEMBER_SELECT,
      take: limit + 1,
      ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
    }),
    prisma.loyaltyMember.count({ where }),
  ]);
  const page = rows.slice(0, limit);
  return { items: page, total, nextCursor: rows.length > limit ? page[page.length - 1]?.id ?? null : null };
}

export async function memberEvents(memberId: string, take = 30) {
  return prisma.loyaltyEvent.findMany({
    where: { memberId },
    orderBy: { createdAt: 'desc' },
    take,
    select: {
      id: true,
      type: true,
      amount: true,
      visit: true,
      spend: true,
      rewardTitle: true,
      note: true,
      createdAt: true,
    },
  });
}

// ─── balance changes ──────────────────────────────────────────────────────

type Tx = Prisma.TransactionClient;

interface ProgramRules {
  id: string;
  kind: string;
  pointsPerVisit: number;
  pointsPerSpend: number;
  spendStep: number;
  visitCooldownMinutes: number;
  expiryDays: number | null;
  birthdayReward: string | null;
}

async function writeOffLapsed(
  tx: Tx,
  program: ProgramRules,
  memberId: string,
  now: Date,
  actor?: LoyaltyActor | null,
): Promise<number> {
  if (!program.expiryDays) return 0;
  const m = await tx.loyaltyMember.findUnique({
    where: { id: memberId },
    select: { balance: true, lastVisitAt: true, createdAt: true },
  });
  if (!m) return 0;
  const lost = expiredBalance(m, program.expiryDays, now);
  if (lost <= 0) return 0;
  const res = await tx.loyaltyMember.updateMany({
    where: { id: memberId, balance: m.balance },
    data: { balance: 0 },
  });
  if (res.count === 0) return 0;
  await tx.loyaltyEvent.create({
    data: {
      programId: program.id,
      memberId,
      type: 'expire',
      amount: -lost,
      actorId: actor?.id ?? null,
      actorSource: actor?.source ?? null,
      restaurantId: actor?.restaurantId ?? null,
    },
  });
  return lost;
}

/** Writes off a lapsed balance outside another change (card view, lookup). */
export async function settleLapsedBalance(program: ProgramRules, memberId: string, now = new Date()): Promise<number> {
  if (!program.expiryDays) return 0;
  return prisma.$transaction((tx) => writeOffLapsed(tx, program, memberId, now));
}

async function finish(tx: Tx, memberId: string): Promise<LoyaltyMemberRow> {
  return tx.loyaltyMember.findUniqueOrThrow({ where: { id: memberId }, select: LOYALTY_MEMBER_SELECT });
}

/**
 * A visit: adds stamps / points and counts the visit. Refused with
 * `COOLDOWN` (and the minutes left) when the last visit is within the
 * program's cooldown, unless the staff confirms (`override`).
 */
export async function earnLoyalty(
  program: ProgramRules,
  memberId: string,
  input: { count?: number | null; spend?: number | null; override?: boolean; note?: string | null },
  actor: LoyaltyActor,
  now = new Date(),
): Promise<{ member: LoyaltyMemberRow; amount: number; expired: number }> {
  const amount = computeEarn(program, input);
  if (amount <= 0) throw new LoyaltyError('NOTHING_TO_ADD');
  return prisma.$transaction(async (tx) => {
    const expired = await writeOffLapsed(tx, program, memberId, now, actor);
    const cutoff = new Date(now.getTime() - program.visitCooldownMinutes * 60_000);
    const res = await tx.loyaltyMember.updateMany({
      where: {
        id: memberId,
        programId: program.id,
        ...(input.override || program.visitCooldownMinutes <= 0
          ? {}
          : { OR: [{ lastVisitAt: null }, { lastVisitAt: { lte: cutoff } }] }),
      },
      data: {
        balance: { increment: amount },
        lifetimeEarned: { increment: amount },
        visits: { increment: 1 },
        lastVisitAt: now,
      },
    });
    if (res.count === 0) {
      const m = await tx.loyaltyMember.findFirst({
        where: { id: memberId, programId: program.id },
        select: { lastVisitAt: true },
      });
      if (!m) throw new LoyaltyError('MEMBER_NOT_FOUND', 404);
      const left = cooldownRemainingMs(m.lastVisitAt, program.visitCooldownMinutes, now);
      throw new LoyaltyError('COOLDOWN', 409, { minutesLeft: Math.max(1, Math.ceil(left / 60_000)) });
    }
    await tx.loyaltyEvent.create({
      data: {
        programId: program.id,
        memberId,
        type: 'earn',
        amount,
        visit: true,
        spend: normalizeKind(program.kind) === 'points' && input.spend ? Math.trunc(input.spend) : null,
        note: input.override ? (input.note ? `override · ${input.note}` : 'override') : input.note ?? null,
        actorId: actor.id,
        actorSource: actor.source,
        restaurantId: actor.restaurantId ?? null,
      },
    });
    return { member: await finish(tx, memberId), amount, expired };
  });
}

/** Gives a reward: takes its cost from the balance (never below zero). */
export async function redeemLoyaltyReward(
  program: ProgramRules,
  memberId: string,
  rewardId: string,
  actor: LoyaltyActor,
  now = new Date(),
): Promise<{ member: LoyaltyMemberRow; rewardTitle: string }> {
  const reward = await prisma.loyaltyReward.findFirst({
    where: { id: rewardId, programId: program.id, isActive: true },
    select: { id: true, title: true, cost: true },
  });
  if (!reward) throw new LoyaltyError('REWARD_NOT_FOUND', 404);
  return prisma.$transaction(async (tx) => {
    await writeOffLapsed(tx, program, memberId, now, actor);
    const res = await tx.loyaltyMember.updateMany({
      where: { id: memberId, programId: program.id, balance: { gte: reward.cost } },
      data: { balance: { decrement: reward.cost }, rewardsRedeemed: { increment: 1 } },
    });
    if (res.count === 0) {
      const exists = await tx.loyaltyMember.count({ where: { id: memberId, programId: program.id } });
      throw new LoyaltyError(exists ? 'NOT_ENOUGH_BALANCE' : 'MEMBER_NOT_FOUND', exists ? 409 : 404);
    }
    await tx.loyaltyEvent.create({
      data: {
        programId: program.id,
        memberId,
        type: 'redeem',
        amount: -reward.cost,
        rewardId: reward.id,
        rewardTitle: reward.title,
        actorId: actor.id,
        actorSource: actor.source,
        restaurantId: actor.restaurantId ?? null,
      },
    });
    return { member: await finish(tx, memberId), rewardTitle: reward.title };
  });
}

/** Records the yearly birthday gift (no balance change). */
export async function giveBirthdayGift(
  program: ProgramRules,
  memberId: string,
  actor: LoyaltyActor,
  timeZone?: string | null,
  now = new Date(),
): Promise<LoyaltyMemberRow> {
  const { year } = zonedMonthYear(now, timeZone);
  return prisma.$transaction(async (tx) => {
    const m = await tx.loyaltyMember.findFirst({
      where: { id: memberId, programId: program.id },
      select: { birthMonth: true, lastBirthdayRewardYear: true },
    });
    if (!m) throw new LoyaltyError('MEMBER_NOT_FOUND', 404);
    if (!birthdayGiftAvailable(program, m, now, timeZone)) throw new LoyaltyError('BIRTHDAY_NOT_AVAILABLE', 409);
    const res = await tx.loyaltyMember.updateMany({
      where: {
        id: memberId,
        OR: [{ lastBirthdayRewardYear: null }, { lastBirthdayRewardYear: { not: year } }],
      },
      data: { lastBirthdayRewardYear: year },
    });
    if (res.count === 0) throw new LoyaltyError('BIRTHDAY_NOT_AVAILABLE', 409);
    await tx.loyaltyEvent.create({
      data: {
        programId: program.id,
        memberId,
        type: 'birthday',
        amount: 0,
        rewardTitle: program.birthdayReward,
        actorId: actor.id,
        actorSource: actor.source,
        restaurantId: actor.restaurantId ?? null,
      },
    });
    return finish(tx, memberId);
  });
}

/** Manual correction (managers only); the note says why. */
export async function adjustLoyaltyBalance(
  program: ProgramRules,
  memberId: string,
  delta: number,
  note: string,
  actor: LoyaltyActor,
): Promise<LoyaltyMemberRow> {
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > LOYALTY_LIMITS.adjustMax) {
    throw new LoyaltyError('INVALID_ADJUST');
  }
  return prisma.$transaction(async (tx) => {
    const res = await tx.loyaltyMember.updateMany({
      where: { id: memberId, programId: program.id, ...(delta < 0 ? { balance: { gte: -delta } } : {}) },
      data: {
        balance: { increment: delta },
        ...(delta > 0 ? { lifetimeEarned: { increment: delta } } : {}),
      },
    });
    if (res.count === 0) {
      const exists = await tx.loyaltyMember.count({ where: { id: memberId, programId: program.id } });
      throw new LoyaltyError(exists ? 'NOT_ENOUGH_BALANCE' : 'MEMBER_NOT_FOUND', exists ? 409 : 404);
    }
    await tx.loyaltyEvent.create({
      data: {
        programId: program.id,
        memberId,
        type: 'adjust',
        amount: delta,
        note: note.slice(0, LOYALTY_LIMITS.noteMax),
        actorId: actor.id,
        actorSource: actor.source,
        restaurantId: actor.restaurantId ?? null,
      },
    });
    return finish(tx, memberId);
  });
}

// ─── statistics ───────────────────────────────────────────────────────────

export interface LoyaltyStats {
  members: number;
  newMembers30: number;
  activeMembers30: number;
  visits30: number;
  rewards30: number;
  returningMembers: number;
  visitedMembers: number;
  rewardReady: number;
  /** Visits per day, oldest first, last 14 days (business time zone not applied: UTC days). */
  daily: Array<{ day: string; visits: number }>;
}

export async function loyaltyStats(
  program: { id: string; rewards: Array<{ title: string; cost: number; isActive: boolean }> },
  now = new Date(),
): Promise<LoyaltyStats> {
  const since30 = new Date(now.getTime() - 30 * 86_400_000);
  const since14 = new Date(now.getTime() - 13 * 86_400_000);
  since14.setUTCHours(0, 0, 0, 0);
  const minCost = activeRewards(program.rewards).map((r) => r.cost)[0] ?? null;
  const id = program.id;
  const [members, newMembers30, activeMembers30, visits30, rewards30, returningMembers, visitedMembers, rewardReady, daily] =
    await prisma.$transaction([
      prisma.loyaltyMember.count({ where: { programId: id } }),
      prisma.loyaltyMember.count({ where: { programId: id, createdAt: { gte: since30 } } }),
      prisma.loyaltyMember.count({ where: { programId: id, lastVisitAt: { gte: since30 } } }),
      prisma.loyaltyEvent.count({ where: { programId: id, type: 'earn', visit: true, createdAt: { gte: since30 } } }),
      prisma.loyaltyEvent.count({ where: { programId: id, type: 'redeem', createdAt: { gte: since30 } } }),
      prisma.loyaltyMember.count({ where: { programId: id, visits: { gte: 2 } } }),
      prisma.loyaltyMember.count({ where: { programId: id, visits: { gte: 1 } } }),
      prisma.loyaltyMember.count({
        where: { programId: id, balance: { gte: minCost ?? Number.MAX_SAFE_INTEGER } },
      }),
      prisma.$queryRaw<Array<{ day: Date; visits: bigint }>>`
        SELECT date_trunc('day', "created_at") AS "day", COUNT(*)::bigint AS "visits"
        FROM "loyalty_events"
        WHERE "program_id" = ${id} AND "type" = 'earn' AND "visit" = TRUE AND "created_at" >= ${since14}
        GROUP BY 1
      `,
    ]);
  const byDay = new Map(daily.map((d) => [d.day.toISOString().slice(0, 10), Number(d.visits)]));
  const days: Array<{ day: string; visits: number }> = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(since14.getTime() + i * 86_400_000).toISOString().slice(0, 10);
    days.push({ day: d, visits: byDay.get(d) ?? 0 });
  }
  return {
    members,
    newMembers30,
    activeMembers30,
    visits30,
    rewards30,
    returningMembers,
    visitedMembers,
    rewardReady: minCost === null ? 0 : rewardReady,
    daily: days,
  };
}

export function loyaltyErrorResponseBody(err: LoyaltyError) {
  return { error: err.code, code: err.code, ...(err.extra ?? {}) };
}

/** Public origin for card / join links (never localhost in a real deploy). */
export function loyaltyPublicBaseUrl(envUrl: string | undefined = process.env.NEXT_PUBLIC_APP_URL): string {
  const normalized = envUrl?.trim().replace(/\/+$/, '');
  const isLocal = normalized ? /localhost|127\.0\.0\.1/i.test(normalized) : false;
  return normalized && !isLocal ? normalized : 'https://www.buaze.com';
}

// ─── public (customer) ────────────────────────────────────────────────────

/** A published program whose business and module are on, or null. */
export async function loadPublicLoyaltyProgram(slug: string) {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const program = await prisma.loyaltyProgram.findUnique({
    where: { slug },
    select: {
      ...LOYALTY_PROGRAM_SELECT,
      restaurant: {
        select: {
          name: true,
          slug: true,
          isActive: true,
          loyaltyEnabled: true,
          menuEnabled: true,
          menuPublished: true,
          address: true,
          city: true,
          phone: true,
          website: true,
          instagramUrl: true,
          facebookUrl: true,
          whatsappUrl: true,
        },
      },
      branches: {
        orderBy: { createdAt: 'asc' },
        select: { restaurant: { select: { name: true, isActive: true, loyaltyEnabled: true } } },
      },
    },
  });
  if (!program || !program.isActive || !program.restaurant.isActive || !program.restaurant.loyaltyEnabled) return null;
  return program;
}
export type PublicLoyaltyProgram = NonNullable<Awaited<ReturnType<typeof loadPublicLoyaltyProgram>>>;

/** What the customer's card page shows. Never the e-mail, only phone's last 2 digits. */
export async function loadPublicLoyaltyCard(token: string, now = new Date()) {
  if (!/^[A-Za-z0-9_-]{24,64}$/.test(token)) return null;
  const base = await prisma.loyaltyMember.findUnique({
    where: { cardToken: token },
    select: { id: true, program: { select: { slug: true } } },
  });
  if (!base) return null;
  const program = await loadPublicLoyaltyProgram(base.program.slug);
  if (!program) return null;
  await settleLapsedBalance(program, base.id, now);
  const [member, events] = await prisma.$transaction([
    prisma.loyaltyMember.findUniqueOrThrow({
      where: { id: base.id },
      select: {
        id: true,
        code: true,
        name: true,
        firstName: true,
        phone: true,
        customerAccountId: true,
        balance: true,
        visits: true,
        lifetimeEarned: true,
        rewardsRedeemed: true,
        lastVisitAt: true,
        createdAt: true,
        birthMonth: true,
        lastBirthdayRewardYear: true,
      },
    }),
    prisma.loyaltyEvent.findMany({
      where: { memberId: base.id },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: { id: true, type: true, amount: true, rewardTitle: true, createdAt: true },
    }),
  ]);
  return { program, member, events };
}
export type PublicLoyaltyCard = NonNullable<Awaited<ReturnType<typeof loadPublicLoyaltyCard>>>;

/** JSON-safe card for the page and its polling endpoint. */
export function toPublicCardDto(card: PublicLoyaltyCard) {
  const { program, member, events } = card;
  const firstName = member.firstName?.trim() || member.name?.trim().split(/\s+/)[0] || null;
  return {
    business: publicBusiness(program),
    portal: readLoyaltyPortal(program.portal),
    program: {
      slug: program.slug,
      name: program.name,
      kind: normalizeKind(program.kind),
      pointsPerVisit: program.pointsPerVisit,
      pointsPerSpend: program.pointsPerSpend,
      spendStep: program.spendStep,
      expiryDays: program.expiryDays,
      birthdayReward: program.birthdayReward,
      tiers: readLoyaltyTiers(program.tiers),
      terms: program.terms,
      stampShape: readStampShape(program.stampShape),
      rewards: activeRewards(program.rewards).map((r) => ({ id: r.id, title: r.title, description: r.description, cost: r.cost })),
    },
    member: {
      firstName,
      code: member.code,
      hasAccount: Boolean(member.customerAccountId),
      phoneEnd: member.phone ? member.phone.replace(/\D/g, '').slice(-2) : null,
      balance: member.balance,
      visits: member.visits,
      lifetimeEarned: member.lifetimeEarned,
      rewardsRedeemed: member.rewardsRedeemed,
      lastVisitAt: member.lastVisitAt?.toISOString() ?? null,
      createdAt: member.createdAt.toISOString(),
      birthMonth: member.birthMonth,
      lastBirthdayRewardYear: member.lastBirthdayRewardYear,
    },
    events: events.map((e) => ({ id: e.id, type: e.type, amount: e.amount, rewardTitle: e.rewardTitle, createdAt: e.createdAt.toISOString() })),
  };
}
export type PublicCardDto = ReturnType<typeof toPublicCardDto>;

/** The QR of a card as an image address: the card's own link, black on white. */
export async function cardQrImage(slug: string, token: string): Promise<string> {
  const svg = await QRCode.toString(`${loyaltyPublicBaseUrl()}${loyaltyCardPath(slug, token)}`, {
    type: 'svg',
    margin: 0,
    errorCorrectionLevel: 'M',
  });
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

// ─── wallet (/hesap) ──────────────────────────────────────────────────────

export const WALLET_CARD_SELECT = {
  id: true,
  cardToken: true,
  code: true,
  balance: true,
  lastVisitAt: true,
  createdAt: true,
  customerAccountId: true,
  events: { orderBy: { createdAt: 'desc' }, take: 1, select: { id: true, type: true, rewardTitle: true } },
  program: {
    select: {
      slug: true,
      name: true,
      kind: true,
      expiryDays: true,
      accentColor: true,
      stampShape: true,
      isActive: true,
      portal: true,
      rewards: { where: { isActive: true }, orderBy: { cost: 'asc' }, select: { id: true, title: true, cost: true } },
      restaurant: { select: { name: true, isActive: true, loyaltyEnabled: true } },
    },
  },
} satisfies Prisma.LoyaltyMemberSelect;

/** One card of the wallet with all it needs at a till, its QR included. */
export async function toWalletCard(row: Prisma.LoyaltyMemberGetPayload<{ select: typeof WALLET_CARD_SELECT }>, now = new Date()) {
  const { program } = row;
  return {
    id: row.id,
    token: row.cardToken,
    cardPath: loyaltyCardPath(program.slug, row.cardToken),
    code: row.code,
    // A lapsed balance is written off at the next visit; until then it is not shown as if it were still there.
    balance: row.balance - expiredBalance(row, program.expiryDays, now),
    lastVisitAt: row.lastVisitAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    /** What happened last, so an open wallet can tell a stamp from a used reward. */
    lastEvent: row.events[0] ?? null,
    /** Kept in a Buaze account (whose, nobody is told). */
    inAccount: row.customerAccountId !== null,
    /** The business runs the card right now. */
    available: program.isActive && program.restaurant.isActive && program.restaurant.loyaltyEnabled,
    businessName: program.restaurant.name,
    logoUrl: readLoyaltyPortal(program.portal).logoUrl,
    qr: await cardQrImage(program.slug, row.cardToken),
    program: {
      name: program.name,
      kind: normalizeKind(program.kind),
      expiryDays: program.expiryDays,
      accentColor: program.accentColor,
      stampShape: readStampShape(program.stampShape),
      rewards: program.rewards,
    },
  };
}
export type WalletCard = Awaited<ReturnType<typeof toWalletCard>>;

/** A card this phone knows by its link, for the wallet of somebody who is not signed in. */
export async function loadWalletCard(token: string): Promise<WalletCard | null> {
  const row = await prisma.loyaltyMember.findUnique({ where: { cardToken: token }, select: WALLET_CARD_SELECT });
  return row ? toWalletCard(row) : null;
}

/** Business details the customer panel shows (only what the business published). */
export function publicBusiness(program: PublicLoyaltyProgram) {
  const r = program.restaurant;
  return {
    name: r.name,
    color: program.accentColor ?? null,
    menuUrl: r.menuEnabled && r.menuPublished ? `/menu/${r.slug}` : null,
    address: [r.address, r.city].filter(Boolean).join(', ') || null,
    phone: r.phone ?? null,
    website: r.website ?? null,
    instagramUrl: r.instagramUrl ?? null,
    facebookUrl: r.facebookUrl ?? null,
    whatsappUrl: r.whatsappUrl ?? null,
    /** A chain card (§61): the other businesses where it is valid. */
    branchNames: program.branches.filter((b) => b.restaurant.isActive && b.restaurant.loyaltyEnabled).map((b) => b.restaurant.name),
  };
}
export type PublicBusiness = ReturnType<typeof publicBusiness>;

/** Business details for the owner's customer-panel preview (same shape as `publicBusiness`). */
export async function loadPortalBusiness(restaurantId: string) {
  const r = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    select: {
      name: true,
      slug: true,
      menuEnabled: true,
      menuPublished: true,
      address: true,
      city: true,
      phone: true,
      website: true,
      instagramUrl: true,
      facebookUrl: true,
      whatsappUrl: true,
    },
  });
  if (!r) return null;
  return {
    name: r.name,
    menuUrl: r.menuEnabled && r.menuPublished ? `/menu/${r.slug}` : null,
    address: [r.address, r.city].filter(Boolean).join(', ') || null,
    phone: r.phone ?? null,
    website: r.website ?? null,
    instagramUrl: r.instagramUrl ?? null,
    facebookUrl: r.facebookUrl ?? null,
    whatsappUrl: r.whatsappUrl ?? null,
  };
}
export type PortalBusinessDto = NonNullable<Awaited<ReturnType<typeof loadPortalBusiness>>>;
