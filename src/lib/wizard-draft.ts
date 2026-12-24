/** What somebody typed in a wizard, kept on their own device until they finish it. */

export const DRAFT_DAYS = 7;
const PREFIX = 'buaze:draft:';

export function draftKey(name: string): string {
  return `${PREFIX}${name}`;
}

export function packDraft(value: unknown, version: number, now = Date.now()): string {
  return JSON.stringify({ v: version, at: now, value });
}

/** Null when there is none, it is too old, another version wrote it, or it is broken. */
export function unpackDraft<T>(raw: string | null, version: number, now = Date.now()): T | null {
  if (!raw) return null;
  try {
    const kept = JSON.parse(raw) as { v?: unknown; at?: unknown; value?: unknown };
    if (!kept || kept.v !== version || typeof kept.at !== 'number') return null;
    const age = now - kept.at;
    if (age < 0 || age > DRAFT_DAYS * 86_400_000) return null;
    return (kept.value ?? null) as T | null;
  } catch {
    return null;
  }
}
