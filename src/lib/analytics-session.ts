// Anonymous, KVKK/GDPR-friendly session tracking.
// No PII. Stored client-side in localStorage; rotates after 30 min of inactivity.

import { randomId } from '@/lib/random-id';

const STORAGE_KEY = 'buaze.menu.sid';
const SESSION_IDLE_MS = 30 * 60 * 1000; // 30 min

interface StoredSession {
  sid: string;
  t: number; // last touched epoch ms
}

export function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const now = Date.now();
    if (raw) {
      const parsed: StoredSession = JSON.parse(raw);
      if (parsed?.sid && typeof parsed.t === 'number' && now - parsed.t < SESSION_IDLE_MS) {
        parsed.t = now;
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        return parsed.sid;
      }
    }
    const sid = randomId();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ sid, t: now }));
    return sid;
  } catch {
    // localStorage unavailable — fall back to in-memory for this page load.
    return randomId();
  }
}

export function detectSourceType(searchParams: URLSearchParams | null): string {
  if (!searchParams) return 'direct';
  const src = searchParams.get('source');
  if (src === 'qr' || src === 'table' || src === 'link' || src === 'delivery') return src;
  if (searchParams.get('table')) return 'table';
  if (searchParams.get('source') === 'qr') return 'qr';
  if (typeof document !== 'undefined' && document.referrer && !document.referrer.includes(window.location.host)) {
    return 'link';
  }
  return 'direct';
}

// Validate a session ID on the server side — shape only, not existence.
export function isValidSessionId(v: unknown): v is string {
  return typeof v === 'string' && v.length >= 16 && v.length <= 64 && /^[a-z0-9-]+$/i.test(v);
}
