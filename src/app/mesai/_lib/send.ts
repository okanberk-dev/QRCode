/**
 * One request from the staff pages to their own handlers (client only,
 * CLAUDE.md §68). It always comes to an end: on weak Wi-Fi a request can hang
 * for minutes, and a person at the door would be looking at "Kaydediliyor…".
 */
export type Sent =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; code: string; data: Record<string, unknown> };

const LIMIT_MS = 15_000;

export async function send(path: string, body: unknown, { limitMs = LIMIT_MS, signal }: { limitMs?: number; signal?: AbortSignal } = {}): Promise<Sent> {
  // By hand instead of AbortSignal.timeout: old tablets do not have it.
  const request = new AbortController();
  const abort = () => request.abort();
  const timer = setTimeout(abort, limitMs);
  signal?.addEventListener('abort', abort);
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: request.signal,
    });
    const text = await res.text();
    let data: Record<string, unknown> | null = null;
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      // Not from our server: a proxy during a restart, or the sign-in page of a guest Wi-Fi (which answers 200).
    }
    if (res.ok && data) return { ok: true, data };
    return { ok: false, code: typeof data?.code === 'string' ? data.code : 'DEFAULT', data: data ?? {} };
  } catch {
    return { ok: false, code: 'OFFLINE', data: {} };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
