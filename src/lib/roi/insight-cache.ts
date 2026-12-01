// AI insight cache — Coolify Redis (`REDIS_URL`, CLAUDE.md §56), else Upstash
// (rollback path until 2026-12-09), else in-memory (dev / preview). One OpenAI call per identical estimate (24 h TTL): the same
// visitor submitting the same values twice gets the same summary — saves
// tokens and keeps the report consistent.
//
// CLAUDE.md §15 ROI insight + §14.2 Upstash pattern.

import { Redis } from '@upstash/redis';
import { getRedis, redisReady } from '@/lib/redis';
import { createHash } from 'crypto';
import type { RoiInsight } from './generate-insight';
import type { RoiPdfData } from './RoiPdf';

const REST_URL =
  process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const REST_TOKEN =
  process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';

const redis: Redis | null =
  !process.env.REDIS_URL && REST_URL && REST_TOKEN ? new Redis({ url: REST_URL, token: REST_TOKEN }) : null;

const TTL_SECONDS = 24 * 60 * 60; // 24 h

// In-memory fallback (reset on cold start; one instance lifetime is enough).
const memCache = new Map<string, { insight: RoiInsight; expiresAt: number }>();

/**
 * Cache key — who asked (email, else business name), the business name (it
 * appears in the summary text), sector, plan and every calculator input. The
 * inputs are already normalised and rounded by roi-model, so the hash is
 * stable. `v:3` keeps entries from older models out (v:2 summaries quoted
 * USD on the Turkish page; v:3 amounts are TL there, USD on English).
 */
export function buildInsightCacheKey(
  data: RoiPdfData,
  locale: 'tr' | 'en',
): string {
  const { inputs } = data;
  const parts = [
    'v:3',
    `loc:${locale}`,
    `id:${(data.email || data.restaurantName).toLowerCase().trim()}`,
    `name:${data.restaurantName.toLowerCase().trim()}`,
    `sec:${data.sector}`,
    `plan:${data.planName ?? ''}:${inputs.planMonthly ?? 'none'}`,
    `c:${inputs.monthlyCustomers}`,
    `r:${inputs.ratingRatePct}`,
    `s:${inputs.replySharePct}`,
    `m:${inputs.minutesManual}`,
    `d:${inputs.minutesWithDraft}`,
    `h:${inputs.hourlyCost}`,
  ];
  // SHA-256 → 16-char hex prefix; collisions are practically impossible.
  const hash = createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 16);
  return `roi:insight:${hash}`;
}

export async function getCachedInsight(key: string): Promise<RoiInsight | null> {
  const local = getRedis();
  if (redisReady(local)) {
    try {
      const raw = await local.get(key);
      return raw ? (JSON.parse(raw) as RoiInsight) : null;
    } catch {
      // Fall through to in-memory.
    }
  }
  if (redis) {
    try {
      const value = await redis.get<RoiInsight>(key);
      return value ?? null;
    } catch (err) {
      console.error('[roi/insight-cache] redis get failed', err);
      // Fall through to in-memory.
    }
  }
  const entry = memCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    memCache.delete(key);
    return null;
  }
  return entry.insight;
}

export async function setCachedInsight(
  key: string,
  insight: RoiInsight,
): Promise<void> {
  const local = getRedis();
  if (redisReady(local)) {
    try {
      await local.set(key, JSON.stringify(insight), 'EX', TTL_SECONDS);
      return;
    } catch {
      // Fall through to in-memory.
    }
  }
  if (redis) {
    try {
      await redis.set(key, insight, { ex: TTL_SECONDS });
      return;
    } catch (err) {
      console.error('[roi/insight-cache] redis set failed', err);
      // Fall through to in-memory.
    }
  }
  memCache.set(key, {
    insight,
    expiresAt: Date.now() + TTL_SECONDS * 1000,
  });
  // Keep the in-memory map bounded: drop the oldest entry past 5,000.
  if (memCache.size > 5_000) {
    const firstKey = memCache.keys().next().value;
    if (firstKey) memCache.delete(firstKey);
  }
}

// Lead de-duplication: a cache hit already means "this estimate arrived in the
// last 24 h"; callers check `getCachedInsight(...) !== null`.
